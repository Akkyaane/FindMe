import { Router } from "express";
import { MediaController } from "../controllers/MediaController";
import { upload, resizeImage } from "../middlewares/uploadMiddleware";
import { checkUser } from "../middlewares/UserMiddleware";

const router = Router();
const mediaController = new MediaController();

router.post(
  "/question/:questionId",
  checkUser,
  upload.single("image"),
  resizeImage,
  mediaController.upload
);

export default router;
