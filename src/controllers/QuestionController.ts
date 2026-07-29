import { Request, Response } from "express";
import { validate } from "class-validator";
import Question from "../entities/Question";
import Questionnaire from "../entities/Questionnaire";
import Media from "../entities/Media";
import type { Coordinates } from "../types/geometry";
import Cookies from "cookies";
import { checkUser } from "../middlewares/UserMiddleware";

export default class QuestionController {
  public async create(req: Request, res: Response) {
    try {

      if (!req.body.response) {
        return res.status(400).json({ message: "Une réponse est obligatoire. Veuillez en fournir une." });
      }

        if (!req.file) {
          return res.status(400).json({ message: "Une image est obligatoire. Veuillez en fournir une." });
      }

      let polygon: Coordinates[];

      try {
        const raw = typeof req.body.response === "string"
          ? req.body.response.replace(/\\"/g, '"')
          : req.body.response;
        polygon = typeof raw === "string" ? JSON.parse(raw) : raw;
      } catch {
        return res.status(400).json({ message: "Le format de la réponse est invalide. Veuillez réessayer." });
      }

      if (!Array.isArray(polygon) || polygon.length < 3) {
        return res.status(400).json({ message: "La réponse doit contenir au moins 3 coordonnées. Veuillez en fournir suffisamment." });
      }

      const allValid = polygon.every(
        (p) => typeof p.x === "number" && typeof p.y === "number"
      );

      if (!allValid) {
        return res.status(400).json({ message: "Chaque coordonnée doit avoir des propriétés x et y numériques. Veuillez vérifier les informations fournies." });
      }

      const cookies = new Cookies(req, res);

      const result = await checkUser(cookies.get("JWT Token"));

      if (!result.success) {
        return res.status(401).json({
          message: "Vous devez être connecté pour créer une question. Veuillez vous connecter.",
        });
      }

      const user = result.user;

      const questionnaireId = parseInt(req.body.questionnaireId as string);

      if (isNaN(questionnaireId)) {
        return res.status(400).json({ message: "Un questionnaireId est obligatoire. Veuillez en fournir un." });
      }

      const questionnaire = await Questionnaire.findOneBy({ id: questionnaireId });

      if (!questionnaire) {
        return res.status(404).json({ message: "Le questionnaire est introuvable. Veuillez réessayer." });
      }

      const media = Media.create({
        filename: req.file.filename,
        originalName: req.file.originalname,
        path: req.file.path,
        mimetype: req.file.mimetype,
        size: req.file.size,
      });

      const question = Question.create({
        content: req.body.content,
        response: polygon,
        createdBy: user,
        questionnaire,
        media,
      });

      const errors = [...(await validate(media)), ...(await validate(question))];

      if (errors.length > 0) {
        await media.removeFile();

        return res.status(400).json({
          message: "La validation a échoué. Veuillez vérifier les informations fournies.",
          errors,
        });
      }

      const savedQuestion = await Question.save(question);

      const saved = await Question.findOne({
        where: { id: savedQuestion.id },
        relations: { createdBy: true },
      });

      return res.status(201).json(saved);
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      return res.status(500).json({
        message: "Erreur lors de la création de la question",
        error: details,
      });
    }
  }

  public async delete(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id as string);

      const question = await Question.findOne({ where: { id } });

      if (!question) {
        return res.status(404).json({ message: "La question est introuvable. Veuillez réessayer." });
      }

      const media = question.media;

      await Question.delete(id);

      await media.remove();

      return res.status(200).json({ message: "La question a été supprimée avec succès." });
    } catch (error) {
      return res.status(500).json({
        message: "Une erreur est survenue lors de la suppression de la question. Veuillez réessayer.",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
