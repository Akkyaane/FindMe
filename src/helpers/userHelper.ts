import User from "../entities/User";
import jwt from "jsonwebtoken";

interface Payload {
  data: number;
}

export enum CheckUserError {
  MissingToken = "MISSING_TOKEN",
  ExpiredToken = "EXPIRED_TOKEN",
  InvalidToken = "INVALID_TOKEN",
  UserNotFound = "USER_NOT_FOUND",
  Unknown = "UNKNOWN",
}

export type CheckUserResult =
  | { success: true; user: User }
  | { success: false; error: CheckUserError; message: string };

export async function verifyToken(token?: string): Promise<CheckUserResult> {
  if (!token) {
    return {
      success: false,
      error: CheckUserError.MissingToken,
      message: "Le token est manquant.",
    };
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret");

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof (decoded as Payload).data !== "number"
    ) {
      return {
        success: false,
        error: CheckUserError.InvalidToken,
        message: "Le token est invalide. Veuillez vous reconnecter.",
      };
    }

    const user = await User.findOne({ where: { id: (decoded as Payload).data } });

    if (!user) {
      return {
        success: false,
        error: CheckUserError.UserNotFound,
        message: "L'utilisateur est introuvable. Veuillez vous reconnecter.",
      };
    }

    return {
      success: true,
      user,
    };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return {
        success: false,
        error: CheckUserError.ExpiredToken,
        message: "Le token a expiré. Veuillez vous reconnecter.",
      };
    }

    if (error instanceof jwt.JsonWebTokenError) {
      return {
        success: false,
        error: CheckUserError.InvalidToken,
        message: "Le token est invalide. Veuillez vous reconnecter.",
      };
    }

    return {
      success: false,
      error: CheckUserError.Unknown,
      message: "Une erreur est survenue lors de la vérification du token : " + (error as Error).message,
    };
  }
}
