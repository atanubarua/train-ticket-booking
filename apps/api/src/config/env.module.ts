import { Global, Module } from '@nestjs/common';
import { loadEnvironmentFile } from './env-file.js';
import { Env, readEnv } from './env.js';

@Global()
@Module({
  providers: [
    {
      provide: Env,
      useFactory: () => {
        loadEnvironmentFile();
        return readEnv();
      },
    },
  ],
  exports: [Env],
})
export class EnvModule {}
