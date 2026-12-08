import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { RoleListComponent } from './role-list/role-list.component';

const routes: Routes = [{ path: '', component: RoleListComponent }];

@NgModule({
  declarations: [RoleListComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class RolesModule {}
