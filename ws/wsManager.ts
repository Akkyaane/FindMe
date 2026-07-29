import { randomUUID } from "crypto";
import WebSocket from "ws";
import Questionnaire from "../src/entities/Questionnaire";
import Question from "../src/entities/Question";
import type { Coordinates } from "../src/types/geometry";

type Player = {
  userId: number;
  socket: WebSocket;
};

type GameStatus = "lobby" | "in_progress" | "finished";

type GameSession = {
  gameId: string;
  hostUserId: number;
  status: GameStatus;
  players: Player[];
  questionnaireId: number;
  questions: Question[];
  currentIndex: number;
  answers: Map<number, Map<number, Coordinates>>;
};

type IncomingMessage = {
  type?: unknown;
  userId?: unknown;
  gameId?: unknown;
  questionnaireId?: unknown;
  questionId?: unknown;
  position?: unknown;
};

export default class WsManager {
  private games = new Map<string, GameSession>();

  constructor(server: WebSocket.Server) {
    server.on("connection", (socket) => {
      socket.on("message", (data) => {
        this.handleMessage(socket, data);
      });

      socket.on("close", () => {
        this.handleDisconnect(socket);
      });

      socket.on("error", () => {
        this.handleDisconnect(socket);
      });
    });
  }

  private async handleMessage(socket: WebSocket, raw: WebSocket.RawData): Promise<void> {
    let message: IncomingMessage;

    try {
      message = JSON.parse(raw.toString());
    } catch {
      this.sendError(socket, "Le format du message est invalide. Veuillez réessayer.");

      return;
    }

    try {
      switch (message.type) {
        case "create":
          await this.handleCreate(socket, message);

          return;
        case "join":
          this.handleJoin(socket, message);

          return;
        case "start":
          await this.handleStart(socket, message);

          return;
        case "answer":
          this.handleAnswer(socket, message);

          return;
        case "leave":
          this.handleLeave(socket, message);

          return;
        default:
          this.sendError(socket, "Le type de message est inconnu. Veuillez réessayer.");
      }
    } catch (error) {
      console.error("handleMessage:", error);

      this.sendError(socket, "Une erreur interne est survenue. Veuillez réessayer.");
    }
  }

  private handleDisconnect(socket: WebSocket): void {
    for (const game of this.games.values()) {
      const index = game.players.findIndex((player) => player.socket === socket);

      if (index === -1) {
        continue;
      }

      const [left] = game.players.splice(index, 1);

      if (game.players.length === 0) {
        this.games.delete(game.gameId);

        continue;
      }

      this.broadcast(game, { type: "player_left", userId: left!.userId });

      if (game.status === "in_progress") {
        game.status = "finished";

        this.broadcast(game, {
          type: "game_over",
          gameId: game.gameId,
          reason: "player_left",
        });

        this.games.delete(game.gameId);

        continue;
      }
    }
  }

  private async handleCreate(socket: WebSocket, message: IncomingMessage): Promise<void> {
    if (typeof message.userId !== "number" || typeof message.questionnaireId !== "number") {
      this.sendError(socket, "Les identifiants de l'utilisateur et du questionnaire sont obligatoires.");

      return;
    }

    const questionnaire = await Questionnaire.findOneBy({ id: message.questionnaireId });

    if (!questionnaire) {
      this.sendError(socket, "Le questionnaire est introuvable.");

      return;
    }

    const gameId = randomUUID();

    const game: GameSession = {
      gameId,
      questionnaireId: message.questionnaireId,
      hostUserId: message.userId,
      status: "lobby",
      players: [{ userId: message.userId, socket }],
      questions: [],
      currentIndex: 0,
      answers: new Map(),
    };

    this.games.set(gameId, game);

    this.send(socket, { type: "created", gameId, players: this.playerIds(game) });
  }

  private handleJoin(socket: WebSocket, message: IncomingMessage): void {
    if (typeof message.userId !== "number" || typeof message.gameId !== "string") {
      this.sendError(socket, "Les identifiants de l'utilisateur et de la partie sont obligatoires.");

      return;
    }

    const game = this.games.get(message.gameId);

    if (!game) {
      this.sendError(socket, "La partie est introuvable. Veuillez réessayer.");

      return;
    }

    if (game.status !== "lobby") {
      this.sendError(socket, "La partie a déjà commencé. Vous ne pouvez pas la rejoindre.");

      return;
    }

    if (game.players.length >= 2) {
      this.sendError(socket, "La partie est déjà complète. Vous ne pouvez pas la rejoindre.");

      return;
    }

    if (game.players.some((player) => player.userId === message.userId)) {
      this.sendError(socket, "Vous êtes déjà dans cette partie.");
      return;
    }

    game.players.push({ userId: message.userId, socket });

    this.broadcast(game, { type: "joined", gameId: game.gameId, players: this.playerIds(game) });
  }

  private async handleStart(socket: WebSocket, message: IncomingMessage): Promise<void> {
    if (typeof message.userId !== "number" || typeof message.gameId !== "string") {
      this.sendError(socket, "Les identifiants de l'utilisateur et de la partie sont obligatoires.");

      return;
    }

    const game = this.games.get(message.gameId);

    if (!game) {
      this.sendError(socket, "La partie est introuvable. Veuillez réessayer.");

      return;
    }

    if (game.hostUserId !== message.userId) {
      this.sendError(socket, "Seul l'hôte peut lancer la partie.");

      return;
    }

    if (game.status !== "lobby") {
      this.sendError(socket, "La partie a déjà commencé. Vous ne pouvez pas la relancer.");

      return;
    }

    if (game.players.length < 2) {
      this.sendError(socket, "Il faut au moins deux joueurs pour commencer la partie.");

      return;
    }

    const questions = await Question.find({
      where: { questionnaire: { id: game.questionnaireId } },
      order: { id: "ASC" },
    });

    if (questions.length === 0) {
      this.sendError(socket, "Ce questionnaire ne contient aucune question.");

      return;
    }

    game.questions = questions;

    game.status = "in_progress";

    game.currentIndex = 0;

    this.broadcastQuestion(game);
  }

  private handleAnswer(socket: WebSocket, message: IncomingMessage): void {
    if (
      typeof message.userId !== "number" ||
      typeof message.gameId !== "string" ||
      typeof message.questionId !== "number"
    ) {
      this.sendError(socket, "Les identifiants de l'utilisateur, de la partie et de la question sont obligatoires.");

      return;
    }

    const game = this.games.get(message.gameId);

    if (!game) {
      this.sendError(socket, "La partie est introuvable. Veuillez réessayer.");

      return;
    }

    if (game.status !== "in_progress") {
      this.sendError(socket, "La partie n'est pas en cours.");

      return;
    }

    const player = game.players.find((current) => current.userId === message.userId);

    if (!player) {
      this.sendError(socket, "Vous ne participez pas à cette partie.");

      return;
    }

    const currentQuestion = game.questions[game.currentIndex];

    if (!currentQuestion || currentQuestion.id !== message.questionId) {
      this.sendError(socket, "Ce n'est pas la question en cours.");

      return;
    }

    if (!this.isValidPosition(message.position)) {
      this.sendError(socket, "La position est invalide.");

      return;
    }

    const questionAnswers = game.answers.get(currentQuestion.id);

    if (!questionAnswers) {
      this.sendError(socket, "Cette question n'attend pas de réponse.");

      return;
    }

    if (questionAnswers.has(message.userId)) {
      this.sendError(socket, "Vous avez déjà répondu à cette question.");

      return;
    }

    questionAnswers.set(message.userId, message.position);

    this.broadcast(game, {
      type: "opponent_answered",
      userId: message.userId,
      questionId: currentQuestion.id,
    });

    if (questionAnswers.size === game.players.length) {
      this.reveal(game, currentQuestion, questionAnswers);
    }
  }

  private handleLeave(socket: WebSocket, message: IncomingMessage): void {
    if (typeof message.userId !== "number" || typeof message.gameId !== "string") {
      this.sendError(socket, "Les identifiants de l'utilisateur et de la partie sont obligatoires.");
      
      return;
    }

    const game = this.games.get(message.gameId);

    if (!game) {
      this.sendError(socket, "La partie est introuvable. Veuillez réessayer.");

      return;
    }

    const index = game.players.findIndex((player) => player.userId === message.userId);

    if (index === -1) {
      this.sendError(socket, "Vous ne participez pas à cette partie. Veuillez réessayer.");
      return;
    }

    game.players.splice(index, 1);

    this.send(socket, { type: "left", gameId: game.gameId });

    if (game.players.length === 0) {
      this.games.delete(game.gameId);
      
      return;
    }

    this.broadcast(game, { type: "player_left", userId: message.userId });

    if (game.status === "in_progress") {
      game.status = "finished";

      this.broadcast(game, {
        type: "game_over",
        gameId: game.gameId,
        reason: "player_left",
      });

      this.games.delete(game.gameId);
    }
  }

  private broadcastQuestion(game: GameSession): void {
    const question = game.questions[game.currentIndex];

    if (!question) {
      return;
    }

    game.answers.set(question.id, new Map());

    this.broadcast(game, {
      type: "question",
      index: game.currentIndex,
      total: game.questions.length,
      question: {
        id: question.id,
        content: question.content,
        image: `/uploads/${question.media.filename}`,
      },
    });
  }

  private reveal(
    game: GameSession,
    question: Question,
    questionAnswers: Map<number, Coordinates>
  ): void {
    this.broadcast(game, {
      type: "reveal",
      questionId: question.id,
      correctZone: question.response,
      answers: Array.from(questionAnswers, ([userId, position]) => ({ userId, position })),
    });

    game.currentIndex += 1;

    if (game.currentIndex < game.questions.length) {
      this.broadcastQuestion(game);

      return;
    }

    game.status = "finished";
    this.broadcast(game, { type: "game_over", gameId: game.gameId });
    
    this.games.delete(game.gameId);
  }

  private isValidPosition(position: unknown): position is Coordinates {
    return (
      typeof position === "object" &&
      position !== null &&
      typeof (position as Coordinates).x === "number" &&
      typeof (position as Coordinates).y === "number"
    );
  }

  private playerIds(game: GameSession): number[] {
    return game.players.map((player) => player.userId);
  }

  private broadcast(game: GameSession, payload: unknown): void {
    const data = JSON.stringify(payload);

    for (const player of game.players) {
      if (player.socket.readyState === WebSocket.OPEN) {
        player.socket.send(data);
      }
    }
  }

  private send(socket: WebSocket, payload: unknown): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
    }
  }

  private sendError(socket: WebSocket, message: string): void {
    this.send(socket, { type: "error", message });
  }
}
