import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  BaseEntity,
  OneToOne,
  AfterRemove,
} from "typeorm";
import { IsMimeType, IsPositive, IsString } from "class-validator";
import Question from "./Question";
import fs from "fs";
import path from "path";

@Entity()
export default class Media extends BaseEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  @IsString()
  filename!: string;

  @Column()
  @IsString()
  originalName!: string;

  @Column()
  @IsString()
  path!: string;

  @Column()
  @IsMimeType()
  mimetype!: string;

  @Column()
  @IsPositive()
  size!: number;

  @OneToOne(() => Question, (question) => question.media)
  question?: Question;

  @AfterRemove()
  async removeFile() {
    const fullPath = path.join(process.cwd(), this.path);
    try {
      await fs.promises.unlink(fullPath);
    } catch (error: unknown) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        return;
      }
      console.error(`Échec de la suppression du fichier ${fullPath} :`, error);
    }
  }
}
