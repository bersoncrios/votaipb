import { Component, inject } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';

import { Auth } from '@angular/fire/auth';

import { SharedModule } from 'src/app/shared/shared.module';
import { AuthService } from 'src/app/services/auth.service';
import { ThemeSelectorComponent } from 'src/app/shared/theme-selector/theme-selector.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [SharedModule, RouterModule, ReactiveFormsModule, ThemeSelectorComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss', '../authentication.scss']
})
export class LoginComponent {
  private auth: Auth = inject(Auth);
  private router: Router = inject(Router);
  private fb: FormBuilder = inject(FormBuilder);
  private authService: AuthService = inject(AuthService);


  loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  hide = true;
  loginError = '';

  get email() {
    return this.loginForm.get('email');
  }

  get password() {
    return this.loginForm.get('password');
  }

  getErrorMessage() {
    if (this.email?.hasError('required')) {
      return 'You must enter an email';
    }
    return this.email?.hasError('email') ? 'Not a valid email' : '';
  }

  login() {
    this.loginError = '';
    if (this.loginForm.invalid) return;

    const { email, password } = this.loginForm.value;

    this.authService.signin({ email, password }).subscribe({
      next: async (res: any) => {
        if (res?.user) {
          await this.authService.findData(res.user.uid);
          this.router.navigate(['/dashboard']);
        } else if (res?.error) {
          this.loginError = res.error.message || 'Erro ao fazer login';
        }
      },
      error: (err: any) => {
        console.error(err);
        this.loginError = 'Erro ao fazer login';
      }
    });
  }

  loginWithGoogle() {
    this.loginError = '';

    this.authService.signInWithGoogle().subscribe({
      next: async (res: any) => {
        if (res?.user) {
          await this.authService.findData(res.user.uid);
          this.router.navigate(['/dashboard']);
        } else if (res?.error) {
          this.loginError = res.error.message || 'Erro ao fazer login com Google';
        }
      },
      error: (err: any) => {
        console.error(err);
        this.loginError = 'Erro ao fazer login com Google';
      }
    });
  }
}
