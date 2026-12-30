import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const AnalyzeRequestSchema = z.object({
  clase: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  files: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
        data: z.string().min(10), // base64 without data: prefix
      })
    )
    .min(1)
    .max(5),
});

const ARTEFACTO_KEYS = [
  'wc',
  'lo',
  'lp',
  'lvaj',
  'bo',
  'bll',
  'lvo',
  'mlav',
  'bd',
  'ur',
  'urp',
  'urm',
  'lc',
  'pba',
] as const;

const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    counts: {
      type: 'object',
      properties: {
        wc: { type: 'integer', description: 'Inodoro / WC / Water Closet' },
        lo: { type: 'integer', description: 'Lavamanos / Lavatorio (Lo)' },
        lp: { type: 'integer', description: 'Lavaplatos (Lp)' },
        lvaj: { type: 'integer', description: 'Máquina Lavavajillas (Lvaj / Mlvaj)' },
        bo: { type: 'integer', description: 'Baño Tina (B° / Bo)' },
        bll: { type: 'integer', description: 'Baño Lluvia / Ducha (B°ll / Bll)' },
        lvo: { type: 'integer', description: 'Lavadero (Lvo / Lv)' },
        mlav: { type: 'integer', description: 'Máquina Lavadora (MLav / Mlv)' },
        bd: { type: 'integer', description: 'Bidet (Bd)' },
        ur: { type: 'integer', description: 'Urinario mural (Ur)' },
        urp: { type: 'integer', description: 'Urinario pedestal (UrP)' },
        urm: { type: 'integer', description: 'Urinario tubería perforada por metro lineal (UrM)' },
        lc: { type: 'integer', description: 'Lavacopas (Lc)' },
        pba: { type: 'integer', description: 'Pileta con botagua (PBA)' },
      },
      required: [...ARTEFACTO_KEYS],
    },
    detectedZones: {
      type: 'array',
      description: 'Desglose referencial de artefactos por planta o recinto detectado.',
      items: {
        type: 'object',
        properties: {
          zone: { type: 'string', description: 'Nombre del piso, planta o recinto (ej. Planta 1° Piso - Baño Principal)' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sigla: { type: 'string' },
                nombre: { type: 'string' },
                cantidad: { type: 'integer' },
              },
              required: ['sigla', 'nombre', 'cantidad'],
            },
          },
        },
        required: ['zone', 'items'],
      },
    },
    notes: {
      type: 'string',
      description:
        'Observaciones breves en español sobre posibles ambigüedades, planos repetidos, artefactos dudosos o recomendaciones para que el usuario valide manualmente.',
    },
  },
  required: ['counts', 'detectedZones', 'notes'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze-plan', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error:
          'No se encontró la clave de API en el servidor. Configura GEMINI_API_KEY en el panel Settings > Secrets.',
      });
      return;
    }

    const parsed = AnalyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Archivos inválidos o faltantes. Sube entre 1 y 5 archivos PDF, PNG, JPG o WEBP.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { files, clase } = parsed.data;

    try {
      const inputBlocks: Array<
        | { type: 'document'; mime_type: string; data: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = files.map((file) => {
        const cleanData = file.data.replace(/^data:[^;]+;base64,/, '');
        if (file.mimeType === 'application/pdf') {
          return {
            type: 'document' as const,
            mime_type: 'application/pdf',
            data: cleanData,
          };
        }
        return {
          type: 'image' as const,
          mime_type: file.mimeType,
          data: cleanData,
        };
      });

      const prompt = `Eres un ingeniero sanitario chileno experto en lectura de planos de arquitectura e instalaciones domiciliarias de alcantarillado (RIDAA, Anexo N°1 de siglas y símbolos).

Se adjuntan ${files.length} archivo(s) de planta(s) (${files.map((f) => f.name).join(', ')}). El proyecto usa principalmente artefactos Clase ${clase}.

TU ÚNICA TAREA es registrar el CONTEO EXACTO de artefactos sanitarios visibles en las plantas para construir la Tabla N°2 (Cuadro de U.E.H.).

REGLAS ESTRICTAS:
1. Cuenta ÚNICAMENTE artefactos sanitarios instalados en las plantas (baños, cocinas, logias, quinchos, camarines, etc.).
2. NO cuentes los íconos que aparecen en simbologías, leyendas, cuadros resumen ni detalles constructivos.
3. NO dupliques artefactos si una planta de arquitectura y una planta sanitaria muestran el mismo recinto, ni si un artefacto aparece además en un corte o elevación. Si detectas que dos láminas corresponden al mismo nivel, indícalo claramente en "notes".
4. Distingue correctamente entre:
   - wc: Inodoro / WC
   - lo: Lavamanos / Lavatorio (ojo: distinguir lavamanos de baño vs lavaplatos de cocina)
   - lp: Lavaplatos (fregadero de cocina o quincho)
   - lvaj: Máquina Lavavajillas (símbolo LV / LVAJ en cocina)
   - bo: Baño Tina (tina rectangular)
   - bll: Baño Lluvia / Ducha (cuadrado con X o desagüe de ducha)
   - lvo: Lavadero (en loggia / lavandería)
   - mlav: Máquina Lavadora (cuadrado con círculo / MLAV en loggia)
   - bd: Bidet
   - ur: Urinario mural
   - urp: Urinario pedestal
   - urm: Urinario tubería perforada (cantidad en metros lineales redondeados)
   - lc: Lavacopas (bar / cafetería)
   - pba: Pileta con botagua
5. Si no ves algún artefacto, devuelve 0.
6. En "notes", redacta un resumen breve y técnico indicando qué láminas/plantas detectaste y cualquier punto que el proyectista deba verificar manualmente (por ejemplo: lavavajillas o lavadoras sin etiqueta clara, duchas vs tinas, posibles plantas duplicadas).

Devuelve exclusivamente el JSON según el esquema solicitado.`;

      inputBlocks.push({ type: 'text', text: prompt });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputBlocks,
        system_instruction:
          'Responde siempre en español técnico chileno y devuelve únicamente conteos respaldados por lo visible en las plantas adjuntas.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_RESPONSE_SCHEMA,
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({
          error: 'El servicio de análisis no devolvió resultados para el plano enviado.',
        });
        return;
      }

      const data = JSON.parse(raw) as {
        counts: Record<string, number>;
        detectedZones?: Array<{
          zone: string;
          items: Array<{ sigla: string; nombre: string; cantidad: number }>;
        }>;
        notes?: string;
      };

      const sanitizedCounts: Record<string, number> = {};
      for (const key of ARTEFACTO_KEYS) {
        const val = Number(data.counts?.[key] ?? 0);
        sanitizedCounts[key] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
      }

      res.json({
        counts: sanitizedCounts,
        detectedZones: Array.isArray(data.detectedZones) ? data.detectedZones : [],
        notes: typeof data.notes === 'string' ? data.notes : '',
        fileNames: files.map((f) => f.name),
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      console.error('Error analyzing floor plan:', errorObj);
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      const rawMsg = errorObj?.message || 'Error al analizar las plantas PDF.';
      if (status === 403 || status === 400 && /api.?key/i.test(rawMsg)) {
        res.status(status).json({
          error:
            'No se pudo autenticar con el servicio de análisis. Verifica tu clave en Settings > Secrets.',
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error:
            'Límite temporal de solicitudes alcanzado. Espera unos segundos y vuelve a intentar.',
        });
        return;
      }
      res.status(500).json({
        error: `No fue posible leer las plantas: ${rawMsg}`,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
