import mongoose from 'mongoose';
import Funnel from '@/models/Funnel/funnel.model';
import { SEED_QUIZ_QUESTIONS } from '@/services/Funnel/funnelSeed';
import { env } from '@/config/configurations';

const shouldApply = process.argv.includes('--apply');

function seedQuiz() {
    return SEED_QUIZ_QUESTIONS.map((question) => ({
        ...question,
        options: question.options?.map((option) => ({ ...option })),
        slider: question.slider ? { ...question.slider } : undefined,
    }));
}

async function main() {
    if (!env.mongoUri || !env.mongoDbName) {
        throw new Error('MONGODB_URI and DB_NAME must be set in server/.env');
    }

    await mongoose.connect(env.mongoUri, { dbName: env.mongoDbName });

    try {
        const funnels = await Funnel.find({ status: { $in: ['draft', 'published', 'archived'] } })
            .select('_id slug status content.quiz.questions')
            .lean();
        const missing = funnels.filter((funnel) => !Array.isArray(funnel.content?.quiz?.questions) || funnel.content.quiz.questions.length === 0);

        console.log(`Found ${funnels.length} active funnels; ${missing.length} need the standard quiz backfill.`);
        for (const funnel of funnels) {
            const questions = funnel.content?.quiz?.questions ?? [];
            const choices = questions.filter((question) => question.kind === 'choice');
            console.log(`${funnel.slug}: ${questions.length} questions, ${choices.reduce((count, question) => count + (question.options?.length ?? 0), 0)} choice options`);
        }
        for (const funnel of missing) {
            console.log(`${shouldApply ? 'Updating' : 'Would update'} ${funnel.slug} (${funnel.status})`);
            if (shouldApply) {
                await Funnel.updateOne(
                    { _id: funnel._id },
                    { $set: { 'content.quiz.questions': seedQuiz() } },
                );
            }
        }

        if (!shouldApply) console.log('Dry run only. Re-run with --apply to write these changes.');
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
