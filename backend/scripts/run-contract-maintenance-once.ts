import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';

import { AppModule } from '../src/app.module';
import { ContractAutomationService } from '../src/modules/contracts/contract-automation.service';

async function main() {
  const app =
    await NestFactory.createApplicationContext(
      AppModule,
      {
        logger: ['error', 'warn'],
      },
    );

  try {
    const automation =
      app.get(ContractAutomationService);

    console.log(
      'Running existing contract maintenance...',
    );

    const result =
      await automation.runMaintenance();

    console.dir(result, {
      depth: null,
    });

    console.log(
      'Contract maintenance completed.',
    );
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(
    'Contract maintenance failed:',
    error,
  );

  process.exit(1);
});