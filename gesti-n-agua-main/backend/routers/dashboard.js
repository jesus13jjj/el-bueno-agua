import express from "express";
import pool from "../db.js";

const router = express.Router();

/* ---------------------------------------------------
   📌 MÉTRICAS GENERALES
--------------------------------------------------- */
router.get("/metrics", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        COUNT(*) AS totalLecturas,
        MAX(timestamp) AS ultimaLectura,
        AVG(porcentaje) AS promedioPorcentaje
      FROM sensor_readings
    `);

    return res.json({
      ok: true,
      data: rows[0],
    });
  } catch (error) {
    console.error("❌ Error en /metrics:", error);
    return res.status(500).json({ ok: false, message: "Error obteniendo métricas" });
  }
});

/* ---------------------------------------------------
   📌 ALERTAS (basado en nivel del agua)
--------------------------------------------------- */
router.get("/alerts", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT *
      FROM sensor_readings
      WHERE nivel IN ('bajo', 'critico')
      ORDER BY timestamp DESC
      LIMIT 10
    `);

    return res.json({
      ok: true,
      alerts: rows,
    });
  } catch (error) {
    console.error("❌ Error en /alerts:", error);
    return res.status(500).json({ ok: false, message: "Error obteniendo alertas" });
  }
});

/* ---------------------------------------------------
   📌 REPORTES (historial general)
--------------------------------------------------- */
router.get("/reports", async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT *
      FROM sensor_readings
      ORDER BY timestamp DESC
      LIMIT 50
    `);

    return res.json({
      ok: true,
      reports: rows,
    });
  } catch (error) {
    console.error("❌ Error en /reports:", error);
    return res.status(500).json({ ok: false, message: "Error obteniendo reportes" });
  }
});

export default router;
