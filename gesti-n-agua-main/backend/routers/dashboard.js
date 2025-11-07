import express from "express";
import poolPromise from "../db.js";

const router = express.Router();

function auth(req, res, next) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return res.status(401).json({ error: "Token no enviado" });
  next();
}

function rangeSql(range) {
  switch (range || "day") {
    case "week":
      return { groupFmt: "%a", labelOrder: "DATE(ts)", from: "NOW() - INTERVAL 7 DAY" };
    case "month":
      return { groupFmt: "Semana %u", labelOrder: "MIN(ts)", from: "NOW() - INTERVAL 28 DAY" };
    default:
      return { groupFmt: "%H:%i", labelOrder: "MIN(ts)", from: "CURDATE()" };
  }
}

router.get("/metrics", auth, async (req, res) => {
  try {
    const pool = await poolPromise;
    const range = req.query.range || "day";
    const rt = rangeSql(range);

    const [[today]] = await pool.query(
      `SELECT COALESCE(SUM(liters),0) AS today FROM sensor_readings WHERE DATE(ts) = CURDATE()`
    );

    const [[weekAvg]] = await pool.query(
      `SELECT COALESCE(AVG(daily_total),0) AS weekAvg FROM (
         SELECT DATE(ts) d, SUM(liters) daily_total
         FROM sensor_readings
         WHERE ts >= NOW() - INTERVAL 7 DAY
         GROUP BY DATE(ts)
       ) x`
    );

    const [[alerts]] = await pool.query(
      `SELECT COUNT(*) AS alerts FROM alerts
       WHERE created_at >= NOW() - INTERVAL 1 DAY
       AND level IN ('advertencia','crítica')`
    );

    const [rows] = await pool.query(
      `SELECT DATE_FORMAT(ts, ?) AS label, SUM(liters) AS value
       FROM sensor_readings
       WHERE ts >= ${rt.from}
       GROUP BY label
       ORDER BY ${rt.labelOrder} ASC`,
      [rt.groupFmt]
    );

    res.json({
      today: Number(today.today || 0),
      weekAvg: Number(weekAvg.weekAvg || 0),
      alerts: Number(alerts.alerts || 0),
      labels: rows.map((r) => r.label),
      series: rows.map((r) => Number(r.value)),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "metrics_failed" });
  }
});

router.get("/alerts", auth, async (req, res) => {
  try {
    const pool = await poolPromise;
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 5));
    const [rows] = await pool.query(
      `SELECT id, title, level, DATE_FORMAT(created_at, '%d/%m %H:%i') AS at
       FROM alerts
       ORDER BY created_at DESC
       LIMIT ?`,
      [limit]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "alerts_failed" });
  }
});

router.get("/reports", auth, async (req, res) => {
  try {
    const pool = await poolPromise;
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 10));
    const [rows] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS date,
              type, detail, status
       FROM reports
       ORDER BY created_at DESC
       LIMIT ?`,
      [limit]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "reports_failed" });
  }
});

router.post("/reports", auth, async (req, res) => {
  try {
    const { user_id, type, detail, status } = req.body;
    if (!type || !detail) return res.status(400).json({ error: "Campos obligatorios faltantes" });

    const pool = await poolPromise;
    const [r] = await pool.query(
      `INSERT INTO reports (user_id, type, detail, status)
       VALUES (?, ?, ?, COALESCE(?, 'ok'))`,
      [user_id || null, type, detail, status || null]
    );

    res.json({ ok: true, id: r.insertId });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "report_create_failed" });
  }
});

export default router;
