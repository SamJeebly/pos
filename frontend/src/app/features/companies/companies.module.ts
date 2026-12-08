import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { CompanyListComponent } from './company-list/company-list.component';

const routes: Routes = [{ path: '', component: CompanyListComponent }];

@NgModule({
  declarations: [CompanyListComponent],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class CompaniesModule {}
