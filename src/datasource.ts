import "reflect-metadata";
import { DataSource } from "typeorm";
import User from "./entities/User";
import Question from "./entities/Question";
import Questionnaire from "./entities/Questionnaire";
import { Media } from "./entities/Media";

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  username: process.env.DB_USER || "findme",
  password: process.env.DB_PASSWORD || "findme",
  database: process.env.DB_NAME || "findme",
  logging: true,
  synchronize: true,
  entities: [User, Questionnaire, Question, Media],
});
