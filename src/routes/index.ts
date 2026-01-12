import express, { Application } from "express";
import paymentRouter from "./payment.router";

function routerApi(app: Application) {
  const router = express.Router();
  app.use("/api", router);

  router.use("/payment", paymentRouter);
}

export default routerApi;
