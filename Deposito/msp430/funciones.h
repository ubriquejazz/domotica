#ifndef FUNCIONES_H
#define FUNCIONES_H

#include <msp430.h>

#define BIT_TIME  208       // Ciclos de CPU para 4800 baudios a 1MHz

// Valor devuelto por compute_cycles() cuando no hay medida valida
// (el sensor no responde o ECHO se queda atascado en ALTO).
#define MEAS_ERROR 0xFFFFFFFFUL

void uart_init(int pin);
void uart_write(unsigned char caracter);
void process_meas(unsigned long ciclos, char* outbuff);

#endif