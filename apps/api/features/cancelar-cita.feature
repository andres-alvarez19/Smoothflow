# language: es
@foro4 @uc3
Característica: Cancelación de cita por el paciente
  Como paciente
  Quiero cancelar una cita confirmada
  Para liberar el bloque horario correspondiente

  Antecedentes:
    Dado que el paciente ha iniciado sesión en el portal
    Y existen los pacientes "P001", "P002" y "P003"
    Y existe el médico "Médico A"

  @positivo
  Escenario: Cancelar una cita confirmada
    Dado que existe la cita "C300" del paciente "P004" con el médico "Médico A" en el bloque "A" a 12 días desde hoy a las "10:00"
    Cuando el paciente cancela la cita "C300"
    Entonces la cita "C300" queda con estado "cancelado"
    Y el bloque "A" queda disponible para nuevas reservas

  @negativo
  Escenario: Rechazar la cancelación con menos de 24 horas de anticipación
    Dado que existe una cita confirmada "C400" del paciente "P004" con el médico "Médico A" a 1 horas desde ahora
    Cuando el paciente intenta cancelar la cita "C400"
    Entonces el sistema rechaza la operación por anticipación insuficiente
    Y la cita "C400" queda con estado "confirmado"
