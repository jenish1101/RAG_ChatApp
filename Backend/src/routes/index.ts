import { Router } from "express";
import chatRoutes from "./chat.routes.js";
import documentRoutes from "./document.routes.js";

const router = Router();

router.use("/documents", documentRoutes);
router.use("/chat", chatRoutes);

export default router;
