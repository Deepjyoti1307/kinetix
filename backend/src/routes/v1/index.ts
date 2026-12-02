import { Router } from 'express';
import healthRouter from './health.js';
import authRouter from './auth.js';
import foodsRouter from './foods.js';
import mealsRouter from './meals.js';
import dietPlansRouter from './dietPlans.js';

const router = Router();

router.use('/', healthRouter);
router.use('/auth', authRouter);
router.use('/foods', foodsRouter);
router.use('/meals', mealsRouter);
router.use('/diet-plans', dietPlansRouter);

export default router;
