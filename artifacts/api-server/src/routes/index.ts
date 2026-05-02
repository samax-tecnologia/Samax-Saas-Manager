import { Router, type IRouter } from "express";
import healthRouter from "./health";
import saasRouter from "./saas";
import inboundRouter from "./inbound";
import emailImportsRouter from "./emailImports";

const router: IRouter = Router();

router.use(healthRouter);
router.use(saasRouter);
router.use(inboundRouter);
router.use(emailImportsRouter);

export default router;
