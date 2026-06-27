import { Router, type IRouter } from "express";
import healthRouter from "./health";
import buchungenRouter from "./buchungen";
import kategorienRouter from "./kategorien";
import buchungskontenRouter from "./buchungskonten";
import buchungstexteRouter from "./buchungstexte";
import saldoRouter from "./saldo";
import statistikRouter from "./statistik";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/buchungen", buchungenRouter);
router.use("/kategorien", kategorienRouter);
router.use("/buchungskonten", buchungskontenRouter);
router.use("/buchungstexte", buchungstexteRouter);
router.use("/saldo", saldoRouter);
router.use("/statistik", statistikRouter);

export default router;
