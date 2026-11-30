/* Claws Bby · Dibuja la tarjeta como dos manos: cada sello es una uña pintada. */

// Altura de cada dedo (meñique → pulgar) para que la fila parezca una mano
const DEDOS = [20, 7, 0, 6, 30];

export const dibujarManos = (contenedor, pintadas, total = 10, { nueva = -1 } = {}) => {
    const porMano = Math.ceil(total / 2);
    contenedor.textContent = "";
    let i = 0;
    for (let m = 0; m < 2; m++) {
        const mano = document.createElement("div");
        mano.className = `mano mano-${m === 0 ? "izq" : "der"}`;
        const cantidad = m === 0 ? porMano : total - porMano;
        for (let d = 0; d < cantidad; d++, i++) {
            const dedo = m === 0 ? d : cantidad - 1 - d; // la derecha va en espejo
            const una = document.createElement("span");
            una.className = "una";
            una.style.setProperty("--alto", `${DEDOS[dedo % DEDOS.length]}px`);
            if (dedo === 4) una.classList.add("pulgar");
            if (i < pintadas) una.classList.add("pintada");
            if (i === nueva) una.classList.add("recien");
            if (i === total - 1) {
                una.classList.add("premio");
                una.innerHTML = "<small>50%</small>";
            }
            mano.appendChild(una);
        }
        contenedor.appendChild(mano);
    }
    contenedor.setAttribute("aria-label", `${pintadas} de ${total} uñas pintadas`);
};
