import { Router } from "express";
import users from "./users";
import questionnaires from "./questionnaires";
import questions from "./questions";
import media from "./media";

const router = Router();

router.use("/users", users);
router.use("/questionnaires", questionnaires);
router.use("/questions", questions);
router.use("/media", media);

export default router;
