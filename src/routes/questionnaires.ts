import { Router } from "express";
import QuestionnaireController from "../controllers/QuestionnaireController";
import { upload, resizeImages } from "../middlewares/uploadMiddleware";
import { checkUser } from "../middlewares/UserMiddleware";

const router = Router();
const questionnaireController = new QuestionnaireController();

router.post("/create", checkUser, upload.array("images"), resizeImages, questionnaireController.create);
router.get("/", questionnaireController.getAll);
router.get("/:id", questionnaireController.getOne);
router.delete("/delete/:id", checkUser, questionnaireController.delete);

export default router;
