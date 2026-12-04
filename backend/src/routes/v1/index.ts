import { Router } from 'express';
import healthRouter from './health.js';
import authRouter from './auth.js';
import foodsRouter from './foods.js';
import mealsRouter from './meals.js';
import dietPlansRouter from './dietPlans.js';
import accountRouter from './account.js';
import exercisesRouter from './exercises.js';
import workoutPlansRouter from './workoutPlans.js';
import workoutsRouter from './workouts.js';
import progressRouter from './progress.js';
import mediaRouter from './media.js';
import foodScansRouter from './foodScans.js';

const router = Router();

router.use('/', healthRouter);
router.use('/auth', authRouter);
router.use('/foods', foodsRouter);
router.use('/meals', mealsRouter);
router.use('/diet-plans', dietPlansRouter);
router.use('/account', accountRouter);
router.use('/exercises', exercisesRouter);
router.use('/workout-plans', workoutPlansRouter);
router.use('/workouts', workoutsRouter);
router.use('/progress', progressRouter);
router.use('/media', mediaRouter);
router.use('/food-scans', foodScansRouter);

export default router;
