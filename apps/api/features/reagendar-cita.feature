# language: es
@foro4 @uc2
Característica: Reagendamiento de cita por el paciente
  Como paciente
  Quiero cambiar una cita confirmada a otro horario disponible
  Para adaptar mi atención a mi disponibilidad

  Antecedentes:
    Dado que el paciente ha iniciado sesión en el portal
    Y existen los pacientes "P001", "P002" y "P003"
    Y existe el médico "Médico A"

  @positivo
  Escenario: Reagendar una cita hacia un nuevo bloque disponible
    Dado que existe la cita "C100" del paciente "P004" con el médico "Médico A" en el bloque "A" a 8 días desde hoy a las "10:00"
    Y que el bloque "B" está disponible a 9 días desde hoy a las "11:00"
    Cuando el paciente reagenda la cita "C100" hacia el bloque "B"
    Entonces la cita "C100" queda registrada en el bloque "B"
    Y el bloque "A" queda disponible para nuevas reservas
    Y el bloque "B" deja de estar disponible para nuevas reservas

  @negativo
  Escenario: Rechazar un reagendamiento hacia un horario ocupado
    Dado que existe la cita "C200" del paciente "P004" con el médico "Médico A" en el bloque "A" a 10 días desde hoy a las "09:00"
    Y que el bloque "B" está ocupado por otra cita a 11 días desde hoy a las "11:00"
    Cuando el paciente intenta reagendar la cita "C200" hacia el bloque "B"
    Entonces el sistema rechaza la operación por indisponibilidad
    Y la cita "C200" permanece en el bloque "A"
