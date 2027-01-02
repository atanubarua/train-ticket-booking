import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Route, RouteStop } from './route.entity.js';
import { AdminRoutesController } from './routes.controller.js';
import { RoutesService } from './routes.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Route, RouteStop])],
  controllers: [AdminRoutesController],
  providers: [RoutesService],
  exports: [RoutesService],
})
export class RoutesModule {}
