import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  BaseEntity,
  ManyToOne,
  OneToOne,
  JoinColumn,
} from "typeorm";
import User from "./User";
import {
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import type { Coordinates } from "../types/geometry";
import Questionnaire from "./Questionnaire";
import Media from "./Media";

@Entity()
export default class Question extends BaseEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: "RESTRICT" })
  @JoinColumn({ name: "createdBy" })
  createdBy!: User;

  @Column()
  @IsString()
  @MinLength(4)
  @MaxLength(200)
  content!: string;

  @Column({ type: "jsonb" })
  response!: Coordinates[];

  @ManyToOne(() => Questionnaire, (questionnaire) => questionnaire.questions, {
    nullable: false,
  })
  @JoinColumn({ name: "questionnaireId" })
  questionnaire!: Questionnaire;

  @OneToOne(() => Media, (media) => media.question, { eager: true, cascade: true })
  @JoinColumn({ name: "mediaId" })
  media!: Media;
}
