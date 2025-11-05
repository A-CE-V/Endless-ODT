import dotenv from "dotenv";
dotenv.config();

import express from "express";
import multer, { diskStorage } from "multer";
import axios from "axios";
import { existsSync, mkdirSync, readFileSync, unlinkSync } from "fs";
import { join, extname } from "path";

const app = express();
const port = process.env.PORT || 3000;

// Ensure uploads directory exists
const uploadDir = join(process.cwd(), "uploads");
if (!existsSync(uploadDir)) mkdirSync(uploadDir, { recursive: true });

// Multer setup
const storage = diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + extname(file.originalname)),
});
const upload = multer({ storage });

// Cloudmersive config
const CLOUDMERSIVE_API_KEY = process.env.CLOUDMERSIVE_API_KEY;

// Allowed output formats for ODT
const SUPPORTED_OUTPUTS = ["pdf", "docx", "txt", "rtf", "html"];

// Endpoint: Convert ODT → supported formats
app.post("/convert-odt", upload.single("file"), async (req, res) => {
  const { outputFormat } = req.body;

  // Validate input
  if (!req.file || !outputFormat) {
    return res.status(400).json({ error: "file and outputFormat are required" });
  }

  // Validate file extension
  if (extname(req.file.originalname).toLowerCase() !== ".odt") {
    unlinkSync(req.file.path);
    return res.status(400).json({ error: "Only ODT files are supported" });
  }

  // Validate output format
  if (!SUPPORTED_OUTPUTS.includes(outputFormat.toLowerCase())) {
    unlinkSync(req.file.path);
    return res.status(400).json({
      error: `Invalid output format. Supported formats: ${SUPPORTED_OUTPUTS.join(", ")}`,
    });
  }

  try {
    // Construct Cloudmersive API URL
    const apiUrl = `https://api.cloudmersive.com/convert/odt/to/${outputFormat.toLowerCase()}`;

    const response = await axios.post(apiUrl, readFileSync(req.file.path), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Apikey": CLOUDMERSIVE_API_KEY,
      },
      responseType: "arraybuffer",
    });

    // Clean up
    unlinkSync(req.file.path);

    // Send converted file
    res.set({
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename=converted.${outputFormat.toLowerCase()}`,
    });
    res.send(response.data);

  } catch (error) {
    console.error(error.response?.data || error.message);
    res.status(500).json({
      error: "Conversion failed",
      details: error.response?.data?.Message || error.message,
    });
  }
});

// Health check endpoints
app.get("/health", (req, res) =>
  res.send({ status: "OK", uptime: process.uptime() })
);
app.get("/", (req, res) =>
  res.send("Endless ODT Conversion API (Powered by Cloudmersive) is running")
);

// Start server
app.listen(port, () =>
  console.log(`ODT Conversion API running on port ${port}`)
);
