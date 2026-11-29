# Correos de IslaMercado en español

Cómo ponerlos: Supabase → proyecto **IslaMercado** → **Authentication** → **Emails**.

Para cada correo: elige la pestaña con el nombre indicado, pega el **Asunto** en *Subject* y el bloque de código en *Message body* (borra antes el texto en inglés) y pulsa **Save**.

En las **notificaciones de seguridad** activa además el interruptor *Enable* de cada una.

> Los textos entre llaves (`{{ .ConfirmationURL }}`, `{{ .Token }}`…) son obligatorios: Supabase los sustituye por el enlace o el código. No los borres.


## Plantillas

### Confirm signup

**Asunto:**

```
Confirma tu correo en IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">¡Bienvenido a IslaMercado!</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Gracias por registrarte. Para activar tu cuenta, confirma que este correo es tuyo:</p>
    <p style="margin:22px 0;text-align:center"><a href="{{ .ConfirmationURL }}" style="background:#b4532f;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:8px;font-weight:bold;font-size:15px;display:inline-block">Confirmar mi correo</a></p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5"><span style="font-size:13px;color:#7b7468">El enlace caduca en 1 hora. Si el botón no funciona, copia y pega esta dirección en el navegador:<br><a href="{{ .ConfirmationURL }}" style="color:#b4532f;word-break:break-all">{{ .ConfirmationURL }}</a></span></p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si no creaste una cuenta en IslaMercado, ignora este correo.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Invite user

**Asunto:**

```
Te invitaron a IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Tienes una invitación</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Te han invitado a crear una cuenta en IslaMercado, el mercado online para comprar y vender en Cuba.</p>
    <p style="margin:22px 0;text-align:center"><a href="{{ .ConfirmationURL }}" style="background:#b4532f;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:8px;font-weight:bold;font-size:15px;display:inline-block">Aceptar la invitación</a></p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si no esperabas esta invitación, ignora este correo.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Magic Link

**Asunto:**

```
Tu enlace para entrar en IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Entra en tu cuenta</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Toca el botón para entrar en IslaMercado. El enlace solo sirve una vez y caduca pronto.</p>
    <p style="margin:22px 0;text-align:center"><a href="{{ .ConfirmationURL }}" style="background:#b4532f;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:8px;font-weight:bold;font-size:15px;display:inline-block">Entrar en IslaMercado</a></p>
    <p style="margin:0 0 6px;font-size:14px;color:#4a453c">O escribe este código en la web:</p>
    <p style="margin:0 0 14px;font-size:28px;font-weight:bold;letter-spacing:6px;color:#29261f">{{ .Token }}</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si no pediste entrar, ignora este correo: tu cuenta sigue segura.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Change Email Address

**Asunto:**

```
Confirma tu nuevo correo en IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Confirma tu nuevo correo</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Pediste cambiar el correo de tu cuenta de <strong>{{ .Email }}</strong> a <strong>{{ .NewEmail }}</strong>. Para terminar, confírmalo:</p>
    <p style="margin:22px 0;text-align:center"><a href="{{ .ConfirmationURL }}" style="background:#b4532f;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:8px;font-weight:bold;font-size:15px;display:inline-block">Confirmar el cambio</a></p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si no pediste este cambio, no toques el botón y cambia tu contraseña por seguridad.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Reset Password

**Asunto:**

```
Restablece tu contraseña de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">¿Olvidaste tu contraseña?</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Recibimos una solicitud para cambiar la contraseña de tu cuenta. Toca el botón para elegir una nueva:</p>
    <p style="margin:22px 0;text-align:center"><a href="{{ .ConfirmationURL }}" style="background:#b4532f;color:#ffffff;text-decoration:none;padding:13px 26px;border-radius:8px;font-weight:bold;font-size:15px;display:inline-block">Elegir contraseña nueva</a></p>
    <p style="margin:0 0 6px;font-size:14px;color:#4a453c">O escribe este código en la web:</p>
    <p style="margin:0 0 14px;font-size:28px;font-weight:bold;letter-spacing:6px;color:#29261f">{{ .Token }}</p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5"><span style="font-size:13px;color:#7b7468">El enlace y el código caducan en 1 hora y solo sirven una vez.</span></p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si no pediste cambiar la contraseña, ignora este correo: tu contraseña actual sigue funcionando.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Reauthentication

**Asunto:**

```
Tu código de verificación de IslaMercado: {{ .Token }}
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Confirma que eres tú</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Para completar esta acción en tu cuenta, escribe este código:</p>
    <p style="margin:0 0 14px;font-size:28px;font-weight:bold;letter-spacing:6px;color:#29261f">{{ .Token }}</p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5"><span style="font-size:13px;color:#7b7468">Caduca en pocos minutos. No lo compartas con nadie: el equipo de IslaMercado nunca te lo pedirá.</span></p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si no fuiste tú, cambia tu contraseña de inmediato.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```


## Notificaciones de seguridad

### Password changed

**Asunto:**

```
Se cambió la contraseña de tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Tu contraseña cambió</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">La contraseña de tu cuenta de IslaMercado (<strong>{{ .Email }}</strong>) se acaba de cambiar.</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, entra en IslaMercado y cambia tu contraseña de inmediato (o usa «¿Olvidaste tu contraseña?») y avisa al administrador.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Email address changed

**Asunto:**

```
Se cambió el correo de tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Tu correo cambió</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">El correo de tu cuenta de IslaMercado se cambió de <strong>{{ .OldEmail }}</strong> a <strong>{{ .Email }}</strong>.</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, escribe enseguida al administrador de IslaMercado respondiendo a este correo.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Phone number changed

**Asunto:**

```
Se cambió el teléfono de tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Tu teléfono cambió</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">El teléfono de tu cuenta de IslaMercado se cambió de <strong>{{ .OldPhone }}</strong> a <strong>{{ .Phone }}</strong>.</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, entra en IslaMercado y cambia tu contraseña de inmediato (o usa «¿Olvidaste tu contraseña?») y avisa al administrador.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### MFA method added

**Asunto:**

```
Nuevo método de verificación en tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Añadiste un método de verificación</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Se añadió un nuevo método de verificación en 2 pasos (<strong>{{ .FactorType }}</strong>) a tu cuenta de IslaMercado.</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, entra en IslaMercado y cambia tu contraseña de inmediato (o usa «¿Olvidaste tu contraseña?») y avisa al administrador.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### MFA method removed

**Asunto:**

```
Se quitó un método de verificación de tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Quitaste un método de verificación</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Se quitó un método de verificación en 2 pasos (<strong>{{ .FactorType }}</strong>) de tu cuenta de IslaMercado.</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, entra en IslaMercado y cambia tu contraseña de inmediato (o usa «¿Olvidaste tu contraseña?») y avisa al administrador.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Identity linked

**Asunto:**

```
Nueva forma de entrar en tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Nueva forma de entrar</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Se vinculó <strong>{{ .Provider }}</strong> como nueva forma de entrar en tu cuenta de IslaMercado (<strong>{{ .Email }}</strong>).</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, entra en IslaMercado y cambia tu contraseña de inmediato (o usa «¿Olvidaste tu contraseña?») y avisa al administrador.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```

### Identity unlinked

**Asunto:**

```
Se quitó una forma de entrar en tu cuenta de IslaMercado
```

**Cuerpo (Message body):**

```html
<div style="font-family:Arial,Helvetica,sans-serif;background:#fbf8f3;padding:24px 12px;color:#29261f">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #ece5d9;border-radius:12px;padding:28px 24px">
    <p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#b4532f">IslaMercado</p>
    <h2 style="margin:0 0 14px;font-size:20px;color:#29261f">Se quitó una forma de entrar</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.5">Se desvinculó <strong>{{ .Provider }}</strong> de tu cuenta de IslaMercado (<strong>{{ .Email }}</strong>).</p>
    <p style="margin:24px 0 0;font-size:13px;color:#7b7468">Si NO hiciste este cambio, entra en IslaMercado y cambia tu contraseña de inmediato (o usa «¿Olvidaste tu contraseña?») y avisa al administrador.</p>
  </div>
  <p style="max-width:520px;margin:12px auto 0;font-size:12px;color:#7b7468;text-align:center">IslaMercado · Compra y vende en Cuba</p>
</div>
```
