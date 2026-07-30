import { Router } from "express";
import UserController from "../controllers/UserController";
import { checkUser } from "../middlewares/UserMiddleware";

const router = Router();

const userController = new UserController();

router.post("/signup", userController.signUp);
router.post("/signin", userController.signIn);
router.post("/signout", userController.signOut);
router.delete("/delete/:id", checkUser, userController.delete);

export default router;
