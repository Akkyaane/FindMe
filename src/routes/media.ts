import { Router } from "express";
import { MediaController } from "../controllers/MediaController";
import { upload, resizeImage } from "../middlewares/upload";

const router = Router();
const mediaController = new MediaController();

router.post(
  "/question/:questionId",
  upload.single("image"),
  resizeImage,
  mediaController.upload
);

export default router;
