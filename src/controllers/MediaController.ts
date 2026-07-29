import { Request, Response } from "express";
import { validate } from "class-validator";
import fs from "fs";
import path from "path";
import Media from "../entities/Media";
import Question from "../entities/Question";

export class MediaController {
  public async upload(req: Request, res: Response) {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "Aucun fichier n'a été fourni. Veuillez en fournir un." });
      }

      const questionId = parseInt(req.params.questionId as string);

      const question = await Question.findOne({
        where: { id: questionId },
        relations: { createdBy: true },
      });

      if (!question) {
        await fs.promises
          .unlink(path.join(process.cwd(), req.file.path))
          .catch(() => undefined);

        return res.status(404).json({ message: "La question est introuvable. Veuillez réessayer." });
      }

      if (question.createdBy.id !== req.user!.id) {
        await fs.promises
          .unlink(path.join(process.cwd(), req.file.path))
          .catch(() => undefined);

        return res.status(403).json({ message: "Vous n'êtes pas autorisé à modifier cette question." });
      }

      const media = Media.create({
        filename: req.file.filename,
        originalName: req.file.originalname,
        path: req.file.path,
        mimetype: req.file.mimetype,
        size: req.file.size,
      });

      const errors = await validate(media);

      if (errors.length > 0) {
        await media.removeFile();

        return res.status(400).json({
          message: "La validation a échoué. Veuillez vérifier les informations fournies.",
          errors,
        });
      }

      const oldMedia = question.media;

      question.media = media;

      await question.save();

      await oldMedia.remove();

      return res.status(201).json(media);
    } catch (error) {
      return res.status(500).json({
        message: "Une erreur est survenue lors de l'upload de l'image. Veuillez réessayer.",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
