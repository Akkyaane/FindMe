import { Request, Response } from "express";
import { validate } from "class-validator";
import { AppDataSource } from "../datasource";
import Questionnaire from "../entities/Questionnaire";
import Question from "../entities/Question";
import Media from "../entities/Media";
import type { Coordinates } from "../types/geometry";
import Cookies from "cookies";
import { checkUser } from "../middlewares/UserMiddleware";

export default class QuestionnaireController {
  public async create(req: Request, res: Response) {
    const { title } = req.body;

    if (!title) {
      return res
        .status(400)
        .json({ message: "Le titre est obligatoire. Veuillez en fournir un." });
    }

    const errors = await validate(Questionnaire.create({ title }));

    if (errors.length > 0) {
      return res.status(400).json({
        message:
          "La validation du questionnaire a échoué. Veuillez vérifier les informations fournies.",
        errors: errors,
      });
    }

    if (!req.body.questions) {
      return res
        .status(400)
        .json({
          message:
            "La question est obligatoire. Veuillez en fournir au moins une.",
        });
    }

    let questions: Array<{ content: string; response: Coordinates[] }>;

    try {
      questions =
        typeof req.body.questions === "string"
          ? JSON.parse(req.body.questions)
          : req.body.questions;
    } catch {
      return res
        .status(400)
        .json({
          message: "Le format des questions est invalide. Veuillez réessayer.",
        });
    }

    const files = req.files as Express.Multer.File[];

    if (!files || files.length === 0) {
      return res
        .status(400)
        .json({
          message:
            "Au moins une image est obligatoire. Veuillez en fournir une.",
        });
    }

    if (files.length !== questions.length) {
      return res.status(400).json({
        message: `Le nombre d'images (${files.length}) doit correspondre au nombre de questions (${questions.length}). Veuillez vérifier les informations fournies.`,
      });
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]!;

      const file = files[i]!;

      if (!Array.isArray(q.response) || q.response.length < 3) {
        return res.status(400).json({
          message: `La question ${i + 1} doit avoir au moins 3 coordonnées. Veuillez en fournir suffisamment.`,
        });
      }

      const allValid = q.response.every(
        (p: unknown) =>
          typeof (p as any).x === "number" && typeof (p as any).y === "number"
      );

      if (!allValid) {
        return res.status(400).json({
          message: `Les coordonnées de la question ${i + 1} doivent avoir des propriétés x et y numériques`,
        });
      }

      const errors = [
        ...(await validate(
          Question.create({ content: q.content, response: q.response })
        )),
        ...(await validate(
          Media.create({
            filename: file.filename,
            originalName: file.originalname,
            path: file.path,
            mimetype: file.mimetype,
            size: file.size,
          })
        )),
      ];

      if (errors.length > 0) {
        return res.status(400).json({
          message: `La validation de la question ${i + 1} a échoué. Veuillez vérifier les informations fournies.`,
          errors,
        });
      }
    }

    const cookies = new Cookies(req, res);

    const result = await checkUser(cookies.get("JWT Token"));

    if (!result.success) {
      return res.status(401).json({
        message:
          "Vous devez être connecté pour créer un questionnaire. Veuillez vous connecter.",
      });
    }

    try {
      const transactionResult = await AppDataSource.transaction(async (manager) => {
        const questionnaire = manager.create(Questionnaire, {
          title,
          createdBy: result.user,
        });

        const savedQuestionnaire = await manager.save(questionnaire);

        const savedQuestions: Question[] = [];

        for (let i = 0; i < questions.length; i++) {
          const q = questions[i]!;

          const file = files[i]!;

          const media = manager.create(Media, {
            filename: file.filename,
            originalName: file.originalname,
            path: file.path,
            mimetype: file.mimetype,
            size: file.size,
          });

          const question = manager.create(Question, {
            content: q.content,
            response: q.response,
            createdBy: result.user,
            questionnaire: savedQuestionnaire,
            media,
          });

          savedQuestions.push(await manager.save(question));
        }

        return { ...savedQuestionnaire, questions: savedQuestions };
      });

      return res.status(201).json(transactionResult);
    } catch (error) {
      return res.status(500).json({
        message:
          "Une erreur est survenue lors de la création du questionnaire. Veuillez réessayer.",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  public async getAll(_req: Request, res: Response) {
    try {
      const questionnaires = await Questionnaire.find({
        relations: { createdBy: true, questions: true },
      });

      return res.status(200).json(questionnaires);
    } catch (error) {
      return res
        .status(500)
        .json({
          message:
            "Une erreur est survenue lors de la récupération des questionnaires. Veuillez réessayer.",
          error: error instanceof Error ? error.message : String(error),
        });
    }
  }

  public async getOne(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) {
        return res.status(400).json({ message: "ID invalide" });
      }
      const questionnaire = await Questionnaire.findOne({
        where: { id },
        relations: { createdBy: true, questions: true },
      });
      if (!questionnaire) {
        return res.status(404).json({ message: "Questionnaire introuvable" });
      }
      return res.status(200).json(questionnaire);
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      return res
        .status(500)
        .json({
          message: "Erreur lors de la récupération du questionnaire",
          error: details,
        });
    }
  }

  public async delete(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id as string);

      if (isNaN(id)) {
        return res.status(400).json({ message: "L'identifiant est invalide. Veuillez réessayer." });
      }

      const questionnaire = await Questionnaire.findOne({
        where: { id },
        relations: { questions: { media: true } },
      });

      if (!questionnaire) {
        return res.status(404).json({ message: "Le questionnaire est introuvable. Veuillez réessayer." });
      }

      const medias = questionnaire.questions.map((q) => q.media);

      await Question.delete({ questionnaire: { id } });

      for (const media of medias) {
        await media.remove();
      }

      await Questionnaire.delete(id);
      return res
        .status(200)
        .json({ message: "Le questionnaire a été supprimé avec succès" });
    } catch (error) {
      return res
        .status(500)
        .json({
          message: "Une erreur est survenue lors de la suppression du questionnaire. Veuillez réessayer.",
          error: error instanceof Error ? error.message : String(error),
        });
    }
  }
}
