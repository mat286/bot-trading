# ⚙️ Reglas Automatizables — Estrategia Short 5x + Hedge con ETH (v2)

---

## 🎯 Objetivo

Definir reglas claras y automatizables para:

- Ejecución de la estrategia SHORT (5x)
- Gestión de balas (DCA)
- Uso del cargador extra (ETH como colateral)
- Gestión de deuda
- Take Profit dinámico
- Control de riesgo

---

# 📊 1. Variables Globales

```pseudo
CAPITAL_ESTRATEGIA = 100 USDT
COLATERAL_ETH_USD = 100 USD (en ETH)

APALANCAMIENTO = 5x
BALAS_TOTALES = 30

DEUDA_MAX = 100 USDT
DEUDA_ACTIVA = 0

TP_ACTIVO = false
PNL_MAX = 0
```

# 🔫 2. Sistema de Balas
Inicialización

```pseudo
BALA = CAPITAL_ESTRATEGIA / BALAS_TOTALES
```

## Reglas por PnL
| PnL         | Balas |
| ----------- | ----- |
| Día 1       | 3     |
| PnL > +5%   | 1     |
| 0% a +5%    | 2     |
| 0% a -5%    | 3     |
| -5% a -10%  | 4     |
| -10% a -15% | 5     |
| < -15%      | 6     |


# 🚨 3. Recargas Críticas

| Condición  | Acción               |
| ---------- | -------------------- |
| PnL ≤ -40% | 3 balas + 3 a margen |
| PnL ≤ -60% | 6 balas + 6 a margen |


# 🎯 4. Take Profit Dinámico
Activación
```pseudo
IF PnL >= 20%:
    TP_ACTIVO = true
    PNL_MAX = PnL
```


Actualización
```pseudo
IF TP_ACTIVO:

    IF PnL > PNL_MAX:
        PNL_MAX = PnL

    TP = PNL_MAX - 5%
```

Cierre
```pseudo
IF TP_ACTIVO AND PnL <= TP:
    cerrar_posicion()
```
Protección mínima
```pseudo
TP nunca < 15%
```
# ⚡ 5. Activación del Cargador Extra (ETH)
Condición
```pseudo
IF balas_restantes == 0 AND PnL < 0:
    activar_cargador()
```
# 💰 6. Lógica de Deuda (ETH como colateral)
Activar préstamo

```pseudo
IF DEUDA_ACTIVA == 0:

    pedir_prestamo(100 USDT)
    DEUDA_ACTIVA = 100

    inyectar_a_posicion(100 USDT)
```
Regla clave
NO pedir más de 100 USDT
# 🔁 7. Gestión de Deuda
Caso ganador
```pseudo
IF posicion_cerrada_con_ganancia:

    pagar_deuda(100 + intereses)
    DEUDA_ACTIVA = 0
```

Caso liquidación
```pseudo
IF posicion_liquidada:

    mantener_deuda
    decidir:
        - pagar con ETH
        - esperar
```
# 🪙 8. Recompra de ETH
```pseudo
IF posicion_cerrada_con_ganancia:

    profit = ganancias

    IF DEUDA_ACTIVA == 1:
        pagar_deuda()

    restante = profit - deuda - fees

    comprar_ETH(restante)
```

# 🧮 9. Protección de Colateral
```pseudo
COLLATERAL_RATIO = valor_colateral / deuda

IF COLLATERAL_RATIO < 1.5:
    ALERTA
```

# 🛑 10. Stop Loss Global
```pseudo
IF equity_total < -50%:
    cerrar_todo()
```

# 🔄 11. Loop del Bot

```pseudo
loop cada 10s:

    precio = get_price()
    pnl = get_pnl()

    # TP dinámico
    gestionar_TP()

    # cierre
    if posicion_cerrada:
        gestionar_deuda()
        comprar_ETH()
        reset()

    # balas
    balas = calcular_balas(pnl)
    ejecutar_ordenes(balas)

    # cargador
    if balas_restantes == 0 AND pnl < 0:
        activar_cargador()

    # riesgo
    check_liquidacion()
    check_colateral()

    sleep(10)
```

# ❌ 12. Reglas Prohibidas
- No aumentar deuda progresivamente
- No usar todo el ETH como colateral
- No ignorar liquidación
- No omitir TP
# ✅ 13. Reglas Obligatorias
- Deuda fija: 100 USDT
- Activar TP desde 20%
- Cerrar en TP dinámico
- Usar ETH como hedge, no como trading
- Limitar duración del ciclo