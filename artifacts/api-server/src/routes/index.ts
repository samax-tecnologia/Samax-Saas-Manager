import { Router, type IRouter } from "express";
import healthRouter from "./health";
import saasRouter from "./saas";
import emailImportsRouter from "./emailImports";
import notificationSettingsRouter from "./notificationSettings";

// NOTE: inboundRouter is mounted directly in app.ts BEFORE express.json() so
// the raw body is preserved for Svix signature verification. Do not add it here.

const router: IRouter = Router();

router.use(healthRouter);
router.use(saasRouter);
router.use(emailImportsRouter);
router.use(notificationSettingsRouter);

export default router;
