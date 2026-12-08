import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { OutletListComponent } from './outlet-list/outlet-list.component';

const routes: Routes = [{ path: '', component: OutletListComponent }];

@NgModule({
  declarations: [OutletListComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class OutletsModule {}
