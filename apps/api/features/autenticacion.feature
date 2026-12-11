# language: es
@foro4 @uc13
Característica: Autenticación de usuarios
  Como usuario del sistema
  Quiero iniciar sesión con mis credenciales
  Para acceder al panel correspondiente a mi rol

  @positivo
  Escenario: Autenticar a un usuario con credenciales válidas
    Dado que existe un usuario de personal activo con credenciales válidas
    Cuando el usuario inicia sesión con su correo y contraseña correctos
    Entonces se establece una sesión válida con su rol
    Y el acceso queda registrado en la auditoría

  @negativo
  Escenario: Rechazar credenciales inválidas
    Dado que existe un usuario de personal activo con credenciales válidas
    Cuando el usuario inicia sesión con una contraseña incorrecta
    Entonces el sistema rechaza el acceso
    Y no se establece una sesión válida

  @negativo
  Escenario: Rechazar el acceso de una cuenta desactivada o desvinculada
    Dado que existe un usuario de personal desactivado
    Cuando el usuario intenta iniciar sesión con las credenciales de la cuenta desactivada
    Entonces el sistema rechaza el acceso
    Y no se establece una sesión válida
