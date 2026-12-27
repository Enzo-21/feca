/** Estado del formulario de ingreso (primero el email, después el código). Sin dependencias de servidor. */
export type LoginState = {
  step: "email" | "code";
  email: string;
  message?: string;
  error?: string;
  /** La sesión quedó abierta: el formulario recarga la página de destino. */
  done?: boolean;
};

export const initialLoginState: LoginState = { step: "email", email: "" };
