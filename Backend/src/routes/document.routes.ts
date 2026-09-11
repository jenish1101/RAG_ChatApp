import { Router } from "express";
import {
  getDocuments,
  removeDocument,
  uploadDocument,
} from "../controllers/document.controller.js";
import { uploadSingle } from "../middleware/upload.middleware.js";

const router = Router();

router.get("/", getDocuments);
router.post("/", uploadSingle, uploadDocument);
router.delete("/:id", removeDocument);

export default router;
