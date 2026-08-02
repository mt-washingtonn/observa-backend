declare global {
  namespace Express {
    interface Request {
      /** Заполняется middleware `authenticate`. Отсутствует на публичных маршрутах. */
      auth?: {
        userId: string;
      };
    }
  }
}

export {};
