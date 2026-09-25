import { Router, type IRouter } from "express";
import healthRouter from "./health";
import buchungenRouter from "./buchungen";
import kategorienRouter from "./kategorien";
import buchungskontenRouter from "./buchungskonten";
import buchungstexteRouter from "./buchungstexte";
import saldoRouter from "./saldo";
import statistikRouter from "./statistik";
import dropboxRouter from "./dropbox";
import storageRouter from "./storage";
import sumupRouter from "./sumup";
import einstellungenRouter from "./einstellungen";
import authRouter from "./auth";

const router: IRouter = Router();

router.use("/auth", authRouter);
router.use(storageRouter);
router.use(healthRouter);
router.use("/buchungen", buchungenRouter);
router.use("/kategorien", kategorienRouter);
router.use("/buchungskonten", buchungskontenRouter);
router.use("/buchungstexte", buchungstexteRouter);
router.use("/saldo", saldoRouter);
router.use("/statistik", statistikRouter);
router.use("/dropbox", dropboxRouter);
router.use("/sumup", sumupRouter);
router.use("/einstellungen", einstellungenRouter);

export default router;
