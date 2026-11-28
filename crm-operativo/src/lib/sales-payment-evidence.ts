const databaseName = "crm-sales-payment-evidence";
const objectStoreName = "payment-evidence";

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("El navegador no admite el almacenamiento de soportes de pago."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(objectStoreName)) {
        request.result.createObjectStore(objectStoreName);
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error ?? new Error("No se pudo abrir el almacenamiento de soportes."));
  });
}

export async function saveSalesPaymentEvidence(id: string, file: File): Promise<void> {
  const database = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(objectStoreName, "readwrite");
      transaction.objectStore(objectStoreName).put(file, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("No se pudo guardar el soporte de pago."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Se canceló el guardado del soporte de pago."));
    });
  } finally {
    database.close();
  }
}

export async function readSalesPaymentEvidence(id: string): Promise<Blob | null> {
  const database = await openDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(objectStoreName, "readonly");
      const request = transaction.objectStore(objectStoreName).get(id);
      let evidence: Blob | null = null;

      request.onsuccess = () => {
        evidence = request.result instanceof Blob ? request.result : null;
      };
      request.onerror = () => reject(request.error ?? new Error("No se pudo leer el soporte de pago."));
      transaction.oncomplete = () => resolve(evidence);
      transaction.onerror = () => reject(transaction.error ?? new Error("No se pudo leer el soporte de pago."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Se canceló la lectura del soporte de pago."));
    });
  } finally {
    database.close();
  }
}
