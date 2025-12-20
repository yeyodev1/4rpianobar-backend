import { Router } from "express";
import { 
  initPayment, 
  debitWithToken, 
  webhook, 
  refund, 
  createLinkToPay, 
  verify 
} from "../controllers/payment.controller";

const paymentRouter = Router();

paymentRouter.post("/init", initPayment);
paymentRouter.post("/debit-token", debitWithToken);
paymentRouter.post("/webhook", webhook);
paymentRouter.post("/refund", refund);
paymentRouter.post("/link-to-pay", createLinkToPay);
paymentRouter.post("/verify", verify);

export default paymentRouter;
