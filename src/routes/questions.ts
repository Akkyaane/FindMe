import { Router } from "express";
import QuestionController from "../controllers/QuestionController";
import { upload, resizeImage } from "../middlewares/uploadMiddleware";
import { checkUser } from "../middlewares/UserMiddleware";

const router = Router();
const questionController = new QuestionController();

router.post("/create", checkUser, upload.single("image"), resizeImage, questionController.create);
router.delete("/delete/:id", checkUser, questionController.delete);

export default router;
