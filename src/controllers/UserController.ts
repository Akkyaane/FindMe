import { Request, Response } from "express";
import { QueryFailedError } from "typeorm";
import User from "../entities/User";
import bcrypt from "bcrypt";
import { validate } from "class-validator";
import { checkUser, CheckUserError } from "../middlewares/UserMiddleware";
import jwt from "jsonwebtoken";
import Cookies from "cookies";

export default class UserController {
  private static generateToken(id: number) {
    return jwt.sign({ data: id }, process.env.JWT_SECRET || "secret", {
      expiresIn: "1d",
    });
  }

  public async signUp(req: Request, res: Response) {
    try {
      const user = User.create(
        {
          username: req.body.username,
          email: req.body.email,
          password: req.body.password,
        }
      );

      const errors = await validate(user);

      if (errors.length > 0) {
        return res.status(400).json({
          message:
            "La validation des champs a échoué. Veuillez vérifier les informations fournies.",
          errors: errors,
        });
      }

      const existing = await User.findOne({
        where: [{ email: user.email }, { username: user.username }],
      });

      if (existing) {
        const message =
          existing.email === user.email
            ? "Cet email est déjà utilisé. Veuillez en utiliser un autre."
            : "Ce nom d'utilisateur est déjà utilisé. Veuillez en choisir un autre.";
        return res.status(409).json({ message });
      }

      user.password = await bcrypt.hash(req.body.password, 10);

      await user.save();

      return res.status(201).json({
        message: "L'utilisateur a été créé avec succès.",
        id: user.id,
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        error.message.includes("UNIQUE constraint failed")
      ) {
        return res.status(409).json({
          message:
            "Cet email ou nom d'utilisateur est déjà utilisé. Veuillez en choisir un autre.",
        });
      }
      console.error("signUp:", error);
      return res.status(500).json({
        message:
          "Une erreur est survenue lors de la création de l'utilisateur. Veuillez réessayer.",
      });
    }
  }

  public async signIn(req: Request, res: Response) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          message:
            "Un email et un mot de passe sont requis. Veuillez les fournir.",
        });
      }

      const cookies = new Cookies(req, res);

      const token = cookies.get("JWT Token");

      if (token) {
        const result = await checkUser(token);

        if (!result.success && result.error === CheckUserError.Unknown) {
          return res.status(500).json({
            message:
              "Une erreur est survenue lors de la vérification de l'utilisateur. Veuillez réessayer.",
          });
        }

        if (result.success && result.user.email === email) {
          return res.status(200).json({
            message: `Vous êtes déjà connecté en tant que ${result.user.username}.`,
            id: result.user.id,
          });
        }
      }

      const user = await User.findOne({
        where: { email },
        select: { id: true, username: true, email: true, password: true },
      });

      const isValid = user && (await bcrypt.compare(password, user.password));

      if (!isValid) {
        return res.status(401).json({
          message: "Les identifiants sont invalides. Veuillez réessayer.",
        });
      }

      cookies.set("JWT Token", UserController.generateToken(user.id), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
      });

      return res.status(200).json({
        message: `Vous êtes connecté en tant que ${user.username}.`,
        id: user.id,
      });
    } catch (error) {
      console.error("signIn:", error);
      return res.status(500).json({
        message:
          "Une erreur est survenue lors de l'identification. Veuillez réessayer.",
      });
    }
  }

  public async signOut(req: Request, res: Response) {
    try {
      const cookies = new Cookies(req, res);
      cookies.set("JWT Token", "", { maxAge: 0 });

      return res
        .status(200)
        .json({ message: "Vous êtes déconnecté avec succès." });
    } catch (error) {
      console.error("signOut:", error);
      return res.status(500).json({
        message:
          "Une erreur est survenue lors de la déconnexion. Veuillez réessayer.",
      });
    }
  }

  public async delete(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id as string);

      if (isNaN(id)) {
        return res
          .status(400)
          .json({ message: "L'identifiant est invalide. Veuillez réessayer." });
      }

      const cookies = new Cookies(req, res);

      const result = await checkUser(cookies.get("JWT Token"));

      if (!result.success) {
        return res.status(401).json({
          message:
            "Vous devez être connecté pour supprimer votre compte. Veuillez vous connecter.",
        });
      } else if (result.user.id !== id) {
        return res.status(403).json({
          message: "Vous n'êtes pas autorisé à supprimer ce compte.",
        });
      } else {
        await result.user.remove();

        return res.status(200).json({
          message: "L'utilisateur a été supprimé avec succès.",
          id: result.user.id,
        });
      }
    } catch (error) {
      console.error("delete:", error);
      return res.status(500).json({
        message:
          "Une erreur est survenue lors de la suppression de l'utilisateur. Veuillez réessayer.",
      });
    }
  }
}
