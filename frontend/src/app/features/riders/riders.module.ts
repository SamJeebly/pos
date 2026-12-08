import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { RiderListComponent } from './rider-list/rider-list.component';

const routes: Routes = [{ path: '', component: RiderListComponent }];

@NgModule({
  declarations: [RiderListComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class RidersModule {}
