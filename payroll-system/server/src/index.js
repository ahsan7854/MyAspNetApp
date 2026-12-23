import "dotenv/config";
import express from "express";
import { initializeDatabase } from "./db.js";
import { router } from "./routes.js";

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use("/api", router);
app.use((error, _request, response, _next) => {
  console.error(error);
  if (error.code === "ER_DUP_ENTRY") {
    return response.status(409).json({
      error: "That employee code or email address is already in use",
    });
  }
  response.status(error.status || 500).json({
    error: error.status ? error.message : "An unexpected server error occurred",
  });
});

const port = Number(process.env.PORT || 4000);
try {
  await initializeDatabase();
  app.listen(port, () => {
    console.log(`Payroll API listening on http://localhost:${port}`);
  });
} catch (error) {
  console.error("Could not connect to MySQL or initialize the payroll database.", error);
  process.exitCode = 1;
}
