import { Request, Response, NextFunction } from "express";
import Cookies from "cookies";
import { verifyToken } from "../helpers/userHelper";
export async function checkUser(req: Request, res: Response, next: NextFunction) {
  const cookies = new Cookies(req, res);

  const result = await verifyToken(cookies.get("JWT Token"));

  if (!result.success) {
    return res.status(401).json({
      message: "Vous devez être connecté. Veuillez vous connecter.",
    });
  }

  req.user = result.user;

  next();
}
