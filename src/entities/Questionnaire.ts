import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  BaseEntity,
  CreateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { IsString, MaxLength, MinLength } from "class-validator";
import User from "./User";
import Question from "./Question";

@Entity()
export default class Questionnaire extends BaseEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  @IsString()
  @MinLength(4)
  @MaxLength(100)
  title!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: "RESTRICT" })
  @JoinColumn({ name: "createdBy" })
  createdBy!: User;

  @OneToMany(() => Question, (question) => question.questionnaire)
  questions!: Question[];
}
