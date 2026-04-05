import { Router, type IRouter } from "express";
import healthRouter from "./health";
import saasRouter from "./saas";

const router: IRouter = Router();

router.use(healthRouter);
router.use(saasRouter);

export default router;
