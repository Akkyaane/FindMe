import { Router } from "express";
import QuestionnaireController from "../controllers/QuestionnaireController";
import { upload, resizeImages } from "../middlewares/upload";

const router = Router();
const questionnaireController = new QuestionnaireController();

router.post("/create", upload.array("images"), resizeImages, questionnaireController.create);
router.get("/", questionnaireController.getAll);
router.get("/:id", questionnaireController.getOne);
router.delete("/delete/:id", questionnaireController.delete);

export default router;
