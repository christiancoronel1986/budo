import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'

// --- UTILIDADES GLOBALES ---
const formatFriendlyDate = (fechaISO) => {
  if (!fechaISO) return '';
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const partes = fechaISO.split('-');
  if (partes.length !== 3) return fechaISO;
  const dia = parseInt(partes[2], 10);
  const mes = meses[parseInt(partes[1], 10) - 1];
  const anio = partes[0];
  return `${dia} ${mes} ${anio}`;
};

function App() {
  // 1. Cargar datos iniciales de localStorage para persistencia
  const savedData = JSON.parse(localStorage.getItem('budo_app_data') || '{}');

  // --------- ESTADOS COMPARTIDOS ---------
  const [currentStep, setCurrentStep] = useState(savedData.currentStep || 1)
  const [status, setStatus] = useState({ type: '', message: '' })
  const [isSuccess, setIsSuccess] = useState(savedData.isSuccess || false)
  const [isPrintMode, setIsPrintMode] = useState(savedData.isPrintMode || false)
  const [isResultMode, setIsResultMode] = useState(savedData.isResultMode || false)
  const [isControlMode, setIsControlMode] = useState(savedData.isControlMode || false)
  const [isChecklistMode, setIsChecklistMode] = useState(savedData.isChecklistMode || false)
  const [isHistoryMode, setIsHistoryMode] = useState(savedData.isHistoryMode || false)
  const [historyEvents, setHistoryEvents] = useState([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [editingEventId, setEditingEventId] = useState(savedData.editingEventId || null)
  const [printDesign, setPrintDesign] = useState(savedData.printDesign || 1)
  const [savedEventId, setSavedEventId] = useState(savedData.savedEventId || null) // ID del evento guardado actualmente
  const [sheetZoomMode, setSheetZoomMode] = useState('fit') // 'fit' | 'width'
  const [mobilePreviewMode, setMobilePreviewMode] = useState('cards') // 'cards' | 'sheet'
  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? (document.documentElement.clientWidth || window.innerWidth) : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))

  // --------- ESTADO MODAL CUSTOM ---------
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false, message: '', onConfirm: null, isAlert: false })

  const showAlert = (message) => setConfirmDialog({ isOpen: true, message, onConfirm: null, isAlert: true })
  const showConfirm = (message, onConfirm) => setConfirmDialog({ isOpen: true, message, onConfirm, isAlert: false })

  const renderConfirmModal = () => {
    if (!confirmDialog.isOpen) return null;
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-[2px] px-4 animate-in fade-in duration-200">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-[420px] overflow-hidden">
          <div className="px-6 pt-6 pb-4">
            <h3 className="text-[#111] font-extrabold text-lg mb-2 leading-snug flex items-center gap-2">
              <span className={`material-symbols-outlined text-xl ${confirmDialog.isAlert ? 'text-[#b91d22]' : 'text-amber-500'}`}>
                {confirmDialog.isAlert ? 'info' : 'help'}
              </span>
              {confirmDialog.isAlert ? 'Aviso' : 'Confirmar acción'}
            </h3>
            <p className="text-[#444] text-[15px] leading-relaxed">
              {confirmDialog.message}
            </p>
          </div>
          <div className="px-6 pb-5 pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 bg-gray-50 border-t border-gray-100">
            {confirmDialog.isAlert ? (
              <button
                onClick={() => setConfirmDialog({ isOpen: false, message: '', onConfirm: null, isAlert: false })}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-[#b91d22] hover:bg-[#a0181d] text-white rounded-lg font-bold text-[15px] transition-colors shadow-sm cursor-pointer"
              >
                Aceptar
              </button>
            ) : (
              <>
                <button
                  onClick={() => setConfirmDialog({ isOpen: false, message: '', onConfirm: null, isAlert: false })}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-white hover:bg-gray-100 text-[#333] border border-gray-300 rounded-lg font-bold text-[15px] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (confirmDialog.onConfirm) confirmDialog.onConfirm();
                    setConfirmDialog({ isOpen: false, message: '', onConfirm: null, isAlert: false });
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-[#b91d22] hover:bg-[#a0181d] text-white rounded-lg font-bold text-[15px] transition-colors shadow-sm cursor-pointer"
                >
                  Aceptar
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const hoy = new Date().toLocaleDateString('en-CA')

  // --------- ESTADOS STEP 1: EVENTO ---------
  const [formData, setFormData] = useState(savedData.formData || {
    nombre_evento: '',
    numero_evento: '',
    disciplina: '',
    fecha: hoy,
    ciudad: ''
  })

  // Híbrido de Logo 1
  const [logoMode, setLogoMode] = useState(savedData.logoMode || 'url')
  const [logoFile, setLogoFile] = useState(null)
  const [logoUrlInput, setLogoUrlInput] = useState(savedData.logoUrlInput || '')

  // Híbrido de Logo 2
  const [logo2Mode, setLogo2Mode] = useState(savedData.logo2Mode || 'url')
  const [logo2File, setLogo2File] = useState(null)
  const [logo2UrlInput, setLogo2UrlInput] = useState(savedData.logo2UrlInput || '')

  // Híbrido Watermark
  const [watermarkMode, setWatermarkMode] = useState(savedData.watermarkMode || 'url')
  const [watermarkFile, setWatermarkFile] = useState(null)
  const [watermarkUrlInput, setWatermarkUrlInput] = useState(savedData.watermarkUrlInput || '')

  // Lista dinámica de categorías creadas por el usuario en el Paso 1
  const [categorias, setCategorias] = useState(savedData.categorias || [
    { id: Date.now(), tipo: '', cant: 1 }
  ])

  const [ciudades, setCiudades] = useState([])
  const [nombresEventos, setNombresEventos] = useState([])

  const [isAddingNombre, setIsAddingNombre] = useState(false)
  const [isDeletingNombre, setIsDeletingNombre] = useState(false)
  const [nuevoNombreInput, setNuevoNombreInput] = useState('')
  const [isSavingNombre, setIsSavingNombre] = useState(false)
  const [formErrors, setFormErrors] = useState([]) // Array de IDs de campos con error
  const [tooltipField, setTooltipField] = useState(null) // Campo que muestra el tooltip de advertencia

  const [isAddingCiudad, setIsAddingCiudad] = useState(false)
  const [isDeletingCiudad, setIsDeletingCiudad] = useState(false)
  const [nuevaCiudadInput, setNuevaCiudadInput] = useState('')
  const [isSavingCiudad, setIsSavingCiudad] = useState(false)

  // --------- ESTADOS WIZARD PELEADORES (Pasos 2 al N) ---------
  // Array matriz de datos. Cada posición contiene el array de peleas de una categoría particular.
  const [fightFormsData, setFightFormsData] = useState(savedData.fightFormsData || [])


  // --------- EFECTOS DE MONTAJE Y PERSISTENCIA ---------
  useEffect(() => {
    fetchCiudades()
    fetchNombresEventos()

    // Sincronizar estado inicial con el hash de la URL si existe
    const hash = window.location.hash.replace('#', '');
    if (hash) {
      setIsPrintMode(hash === 'impresion');
      setIsResultMode(hash === 'resultados');
      setIsControlMode(hash === 'control-resultados');
      setIsChecklistMode(hash === 'checklist');
      setIsHistoryMode(hash === 'historial');
      if (hash === 'finalizado') {
        const hasData = savedData.savedEventId || (savedData.fightFormsData && savedData.fightFormsData.length > 0);
        if (hasData) {
          setIsSuccess(true);
        } else {
          setIsSuccess(false);
          setCurrentStep(1);
          window.history.replaceState({}, '', window.location.pathname);
        }
      } else if (hash.startsWith('paso-')) {
        const step = parseInt(hash.split('-')[1]);
        if (!isNaN(step)) { setCurrentStep(step); setIsSuccess(false); }
      }
    }
  }, [])

  // Efecto para guardar datos en localStorage automáticamente ante cualquier cambio
  useEffect(() => {
    const appData = {
      currentStep,
      formData,
      categorias,
      fightFormsData,
      isSuccess,
      isPrintMode,
      isResultMode,
      isControlMode,
      isChecklistMode,
      isHistoryMode,
      savedEventId,
      editingEventId,
      logoMode,
      logoUrlInput,
      logo2Mode,
      logo2UrlInput,
      watermarkMode,
      watermarkUrlInput,
      printDesign
    };
    localStorage.setItem('budo_app_data', JSON.stringify(appData));
  }, [currentStep, formData, categorias, fightFormsData, isSuccess, isPrintMode, isResultMode, isControlMode, isChecklistMode, isHistoryMode, savedEventId, editingEventId, logoMode, logoUrlInput, logo2Mode, logo2UrlInput, watermarkMode, watermarkUrlInput, printDesign]);

  // Efecto para actualizar el título del documento (útil para el nombre del PDF al guardar)
  useEffect(() => {
    let title = 'Generador de Tarjetas';
    const eventInfo = `${formData.nombre_evento}${formData.numero_evento ? ` - ${formData.numero_evento}` : ''}`;

    if (isHistoryMode) {
      title = `Historial de Eventos - ${eventInfo || 'Budo'}`;
    } else if (isPrintMode) {
      title = `Tarjetas de Jueces - ${eventInfo}`;
    } else if (isResultMode) {
      title = `Tarjetas de Resultados - ${eventInfo}`;
    } else if (isControlMode) {
      title = `Control de Resultados - ${eventInfo}`;
    } else if (isChecklistMode) {
      title = `Lista de Chequeo - ${eventInfo}`;
    }

    document.title = title;
  }, [isHistoryMode, isPrintMode, isResultMode, isControlMode, isChecklistMode, formData.nombre_evento, formData.numero_evento]);

  // --------- MEJORAS DE NAVEGACION (SCROLL Y BOTON ATRAS) ---------

  // 1. Efecto para Scroll al inicio al cambiar de vista o paso
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [currentStep, isSuccess, isPrintMode, isResultMode, isControlMode, isChecklistMode, isHistoryMode]);

  // 2. Sincronizar estado con el Historial del Navegador (Hash)
  useEffect(() => {
    let hash = '';
    if (isHistoryMode) hash = 'historial';
    else if (isPrintMode) hash = 'impresion';
    else if (isResultMode) hash = 'resultados';
    else if (isControlMode) hash = 'control-resultados';
    else if (isChecklistMode) hash = 'checklist';
    else if (isSuccess) hash = 'finalizado';
    else if (currentStep > 1) hash = `paso-${currentStep}`;
    else hash = 'registro';

    // Evitar duplicar si el hash ya es el mismo
    if (window.location.hash !== `#${hash}`) {
      window.history.pushState({ step: currentStep, mode: hash }, '', `#${hash}`);
    }
  }, [currentStep, isSuccess, isPrintMode, isResultMode, isControlMode, isChecklistMode, isHistoryMode]);

  // 3. Listener para el botón atrás del navegador o gestos
  useEffect(() => {
    const handlePopState = () => {
      const hash = window.location.hash.replace('#', '');

      // Cerrar vistas especiales si retrocedemos
      setIsPrintMode(hash === 'impresion');
      setIsResultMode(hash === 'resultados');
      setIsControlMode(hash === 'control-resultados');
      setIsChecklistMode(hash === 'checklist');
      setIsHistoryMode(hash === 'historial');

      if (hash === 'finalizado') {
        const hasData = savedEventId || (fightFormsData && fightFormsData.length > 0);
        if (hasData) {
          setIsSuccess(true);
        } else {
          setIsSuccess(false);
          setCurrentStep(1);
          window.history.replaceState({}, '', window.location.pathname);
        }
      } else if (hash.startsWith('paso-')) {
        const step = parseInt(hash.split('-')[1]);
        if (!isNaN(step)) {
          setCurrentStep(step);
          setIsSuccess(false);
        }
      } else if (hash === 'registro' || !hash) {
        setCurrentStep(1);
        setIsSuccess(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const updateViewport = () => {
      setViewportSize({
        w: document.documentElement.clientWidth || window.innerWidth,
        h: window.innerHeight,
      });
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateViewport);
      observer.observe(document.documentElement);
    }
    return () => {
      window.removeEventListener('resize', updateViewport);
      if (observer) observer.disconnect();
    };
  }, []);

  // --------- FUNCIONES DE GESTIÓN DEL HISTORIAL DE EVENTOS ---------
  const fetchHistorialEventos = async () => {
    setIsLoadingHistory(true);
    try {
      const { data, error } = await supabase
        .from('eventos')
        .select('*, peleas(*)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (data) setHistoryEvents(data);
    } catch (err) {
      console.error('Error al cargar historial:', err);
      showAlert('No se pudo cargar el historial de eventos: ' + err.message);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (isHistoryMode) {
      fetchHistorialEventos();
    }
  }, [isHistoryMode]);

  const cargarEventoDesdeHistorial = (evento, modoAccion) => {
    setFormData({
      nombre_evento: evento.nombre_evento || '',
      numero_evento: evento.numero_evento ? evento.numero_evento.toString() : '',
      disciplina: evento.disciplina || '',
      fecha: evento.fecha || hoy,
      ciudad: evento.ciudad || ''
    });

    if (evento.logo_url === '/logo_cramm.png') {
      setLogoMode('cramm'); setLogoUrlInput(''); setLogoFile(null);
    } else if (evento.logo_url) {
      setLogoMode('url'); setLogoUrlInput(evento.logo_url); setLogoFile(null);
    } else {
      setLogoMode('url'); setLogoUrlInput(''); setLogoFile(null);
    }

    if (evento.logo2_url === '/logo_cramm.png') {
      setLogo2Mode('cramm'); setLogo2UrlInput(''); setLogo2File(null);
    } else if (evento.logo2_url) {
      setLogo2Mode('url'); setLogo2UrlInput(evento.logo2_url); setLogo2File(null);
    } else {
      setLogo2Mode('url'); setLogo2UrlInput(''); setLogo2File(null);
    }

    if (evento.watermark_url === '/logo_cramm.png') {
      setWatermarkMode('cramm'); setWatermarkUrlInput(''); setWatermarkFile(null);
    } else if (evento.watermark_url) {
      setWatermarkMode('url'); setWatermarkUrlInput(evento.watermark_url); setWatermarkFile(null);
    } else {
      setWatermarkMode('url'); setWatermarkUrlInput(''); setWatermarkFile(null);
    }

    const peleasOrdenadas = [...(evento.peleas || [])].sort((a, b) => (a.orden || 0) - (b.orden || 0));
    const mapaCategorias = {};

    peleasOrdenadas.forEach((p) => {
      const catKey = p.tipo_pelea || 'General';
      if (!mapaCategorias[catKey]) mapaCategorias[catKey] = [];
      mapaCategorias[catKey].push({
        tipo_pelea: catKey,
        rojo_nombre: p.rojo_nombre || '',
        rojo_apodo: p.rojo_apodo || '',
        rojo_apellido: p.rojo_apellido || '',
        azul_nombre: p.azul_nombre || '',
        azul_apodo: p.azul_apodo || '',
        azul_apellido: p.azul_apellido || ''
      });
    });

    const reconstruidoFightForms = Object.values(mapaCategorias);
    const reconstruidoCategorias = Object.keys(mapaCategorias).map((catName, idx) => ({
      id: Date.now() + idx,
      tipo: catName,
      cant: mapaCategorias[catName].length
    }));

    setFightFormsData(reconstruidoFightForms.length > 0 ? reconstruidoFightForms : []);
    setCategorias(reconstruidoCategorias.length > 0 ? reconstruidoCategorias : [{ id: Date.now(), tipo: '', cant: 1 }]);
    setSavedEventId(evento.id);
    setEditingEventId(evento.id);
    setStatus({ type: '', message: '' });

    setIsHistoryMode(false);

    if (modoAccion === 'ver') {
      setIsSuccess(true);
      setCurrentStep(1);
    } else if (modoAccion === 'editar') {
      setIsSuccess(false);
      setCurrentStep(1);
    }
  };

  const eliminarEventoHistorial = (eventoId, nombreEvento) => {
    showConfirm(`¿Estás seguro de eliminar permanentemente el evento "${nombreEvento}"? Esta acción borrará sus tarjetas y peleas asociadas.`, async () => {
      try {
        await cleanupEvento(eventoId);
        if (savedEventId === eventoId) {
          setSavedEventId(null);
          setEditingEventId(null);
        }
        await fetchHistorialEventos();
        showAlert(`Evento "${nombreEvento}" eliminado correctamente.`);
      } catch (err) {
        showAlert('Error al eliminar evento: ' + err.message);
      }
    });
  };

  const fetchCiudades = async () => {
    try {
      const { data, error } = await supabase.from('ciudades').select('*').order('nombre')
      if (error) throw error
      if (data) setCiudades(data)
    } catch (err) { console.error('Error:', err) }
  }

  const fetchNombresEventos = async () => {
    try {
      const { data, error } = await supabase.from('nombres_eventos').select('*').order('nombre')
      if (error) throw error
      if (data) setNombresEventos(data)
    } catch (err) { console.error('Error:', err) }
  }

  // --------- MANEJO CATÁLOGOS ---------
  const handleSaveNuevoNombre = async () => {
    if (!nuevoNombreInput.trim()) return
    setIsSavingNombre(true)
    try {
      const { error } = await supabase.from('nombres_eventos').insert([{ nombre: nuevoNombreInput.trim() }])
      if (error) throw error
      await fetchNombresEventos()
      setFormData(prev => ({ ...prev, nombre_evento: nuevoNombreInput.trim() }))
      setNuevoNombreInput(''); setIsAddingNombre(false)
    } catch (err) { showAlert('Hubo un error al guardar.') } finally { setIsSavingNombre(false) }
  }

  const executeDeleteNombre = (nombreABorrar) => {
    if (!nombreABorrar) return
    showConfirm(`¿Seguro que quieres eliminar "${nombreABorrar}" permanentemente?`, async () => {
      try {
        const { error } = await supabase.from('nombres_eventos').delete().eq('nombre', nombreABorrar)
        if (error) throw error
        if (formData.nombre_evento === nombreABorrar) { setFormData(prev => ({ ...prev, nombre_evento: '' })) }
        await fetchNombresEventos()
        setIsDeletingNombre(false)
      } catch (err) { showAlert('Hubo un error al eliminar.') }
    })
  }

  const handleSaveNuevaCiudad = async () => {
    if (!nuevaCiudadInput.trim()) return
    setIsSavingCiudad(true)
    try {
      const { error } = await supabase.from('ciudades').insert([{ nombre: nuevaCiudadInput.trim() }])
      if (error) throw error
      await fetchCiudades()
      setFormData(prev => ({ ...prev, ciudad: nuevaCiudadInput.trim() }))
      setNuevaCiudadInput(''); setIsAddingCiudad(false)
    } catch (err) { showAlert('Hubo un error al guardar.') } finally { setIsSavingCiudad(false) }
  }

  const executeDeleteCiudad = (ciudadABorrar) => {
    if (!ciudadABorrar) return
    showConfirm(`¿Seguro que quieres eliminar "${ciudadABorrar}" permanentemente?`, async () => {
      try {
        const { error } = await supabase.from('ciudades').delete().eq('nombre', ciudadABorrar)
        if (error) throw error
        if (formData.ciudad === ciudadABorrar) { setFormData(prev => ({ ...prev, ciudad: '' })) }
        await fetchCiudades()
        setIsDeletingCiudad(false)
      } catch (err) { showAlert('Hubo un error al eliminar.') }
    })
  }


  // --------- LOGICA WIZARD DINAMICO ---------
  const handleChange1 = (e) => {
    let { name, value } = e.target
    if (name === 'disciplina') value = value.toUpperCase()
    setFormData(prev => ({ ...prev, [name]: value }))
    // Limpiar error visual y tooltip al escribir
    if (formErrors.includes(name)) {
      setFormErrors(prev => prev.filter(f => f !== name))
    }
    if (tooltipField === name) setTooltipField(null)
  }

  // Lógica de Categorías Step 1
  const agregarCategoria = () => setCategorias([...categorias, { id: Date.now(), tipo: '', cant: 1 }])
  const removeCategoria = (idx) => setCategorias(categorias.filter((_, i) => i !== idx))
  const updateCategoria = (idx, field, val) => {
    const newCats = [...categorias]
    if (field === 'tipo') val = val.toUpperCase()
    newCats[idx][field] = val
    setCategorias(newCats)
    // Limpiar error visual de categorías
    if (formErrors.includes('categories')) {
      setFormErrors(prev => prev.filter(f => f !== 'categories'))
    }
    if (tooltipField === 'categories') setTooltipField(null)
  }

  const proceedFromStep1 = (e) => {
    e.preventDefault()

    // 1. Validar Datos Básicos y Logo (Campos Obligatorios)
    const logoInvalido = (logoMode === 'url' && !logoUrlInput.trim()) || (logoMode === 'file' && !logoFile);

    // Lista de campos que faltan
    const errors = [];
    if (!formData.nombre_evento.trim()) errors.push('nombre_evento');
    if (!formData.ciudad.trim()) errors.push('ciudad');
    if (!formData.disciplina.trim()) errors.push('disciplina');
    if (!formData.fecha) errors.push('fecha');
    if (logoInvalido) errors.push('logo');

    if (errors.length > 0) {
      setFormErrors(errors);
      setTooltipField(errors[0]);

      // Auto-focus al primer error
      setTimeout(() => {
        const first = errors[0];
        let el = null;
        if (first === 'logo') {
          el = logoMode === 'url' ? document.getElementById('input-logo-url') : document.getElementById('logo-upload');
        } else {
          el = document.getElementById(`input-${first}`);
        }
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      }, 100);
      return;
    }

    // Si llegamos aquí todo lo básico está bien
    setFormErrors([]);
    setTooltipField(null);

    const categoriasValidas = categorias.filter(c => c.tipo.trim() !== '' && parseInt(c.cant) > 0);
    if (categoriasValidas.length === 0) {
      setFormErrors(prev => [...prev, 'categories']);
      setTooltipField('categories');

      // Focus al primer campo de categoría
      setTimeout(() => {
        const el = document.getElementById('input-cat-tipo-0');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      }, 100);
      return;
    }

    // Estrategia de conservación de memoria si el usuario clickea Atraás/Adelante
    const newFightData = categoriasValidas.map((cat) => {
      const grupoExistente = fightFormsData.find(grupo => grupo.length > 0 && grupo[0].tipo_pelea.trim() === cat.tipo.trim());
      const cantidad = parseInt(cat.cant);

      if (grupoExistente) {
        const clon = [...grupoExistente];
        // Añadir campos vacios si el usuario incrementó la cantidad
        while (clon.length < cantidad) {
          clon.push({ tipo_pelea: cat.tipo.trim(), rojo_nombre: '', rojo_apodo: '', rojo_apellido: '', azul_nombre: '', azul_apodo: '', azul_apellido: '' });
        }
        clon.forEach(f => f.tipo_pelea = cat.tipo.trim()); // Por si hubo cambios leves de case
        return clon.slice(0, cantidad); // Rebanar si el usuario bajó la cantidad
      } else {
        // Grupo enteramente nuevo
        return Array.from({ length: cantidad }, () => ({
          tipo_pelea: cat.tipo.trim(),
          rojo_nombre: '', rojo_apodo: '', rojo_apellido: '', azul_nombre: '', azul_apodo: '', azul_apellido: ''
        }))
      }
    });

    setFightFormsData(newFightData)
    setCurrentStep(2) // Siempre avanza al paso 2, indexArray => 0
  }

  const handleVolverAPasoAnterior = () => {
    setCurrentStep(prev => prev - 1)
  }

  const proceedNextCategoryOrSave = (e) => {
    e.preventDefault()

    // Si terminamos las iteraciones normales de categorias, pasamos a la PANTALLA EXCLUSIVA DE RESUMEN
    // Sabemos esto porque totalPasosNormales = 1 (Paso 1) + categoriasValidas.length
    const totalPasosExisten = fightFormsData.length + 1;

    if (currentStep <= totalPasosExisten) {
      setCurrentStep(prev => prev + 1)
    }
  }


  // --------- MANEJADORES DE PELEADORES (Cambios en Textboxes) ---------
  // IndexGrupo = En qué arreglo maestro de categoría estamos. 
  // IndexPelea = Cual pelea de la categoria.
  const handlePeleaChange = (indexGrupo, indexPelea, campo, valor) => {
    const nuevaData = [...fightFormsData];
    // Convertir a mayúsculas campos de texto de peleadores
    const camposMayus = ['rojo_nombre', 'rojo_apellido', 'rojo_apodo', 'azul_nombre', 'azul_apellido', 'azul_apodo'];
    if (camposMayus.includes(campo)) valor = valor.toUpperCase();

    nuevaData[indexGrupo][indexPelea][campo] = valor;
    setFightFormsData(nuevaData);
  }

  // --------- ENVÍO FINAL Y DEFINITIVO AL GUARDAR ULTIMO PASO ---------
  const handleSubmitFINAL = async () => {
    setStatus({ type: 'loading', message: 'Procesando toda la información...' })

    try {
      // 0. SUBIR IMAGENES SI ES NECESARIO
      let finalLogoUrl = null
      let finalLogo2Url = null
      let finalWatermarkUrl = null

      // 1. Marca de Agua
      if (watermarkMode === 'cramm') {
        finalWatermarkUrl = '/logo_cramm.png'
      } else if (watermarkMode === 'url' && watermarkUrlInput.trim()) {
        finalWatermarkUrl = watermarkUrlInput.trim()
      } else if (watermarkMode === 'file' && watermarkFile) {
        setStatus({ type: 'loading', message: 'Subiendo marca de agua...' })
        const fileExt = watermarkFile.name.split('.').pop()
        const fileName = `watermark_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
        const filePath = `${fileName}`

        const { error: uploadError } = await supabase.storage.from('logos').upload(filePath, watermarkFile)
        if (uploadError) throw new Error('Error al subir la marca de agua: ' + uploadError.message)

        const { data: publicUrlData } = supabase.storage.from('logos').getPublicUrl(filePath)
        finalWatermarkUrl = publicUrlData.publicUrl
      }

      // 2. Logo 1 (Principal)
      if (logoMode === 'cramm') {
        finalLogoUrl = '/logo_cramm.png'
      } else if (logoMode === 'url' && logoUrlInput.trim()) {
        finalLogoUrl = logoUrlInput.trim()
      } else if (logoMode === 'file' && logoFile) {
        setStatus({ type: 'loading', message: 'Subiendo logo principal...' })
        const fileExt = logoFile.name.split('.').pop()
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
        const filePath = `${fileName}`

        const { error: uploadError } = await supabase.storage.from('logos').upload(filePath, logoFile)
        if (uploadError) throw new Error('Error al subir la imagen al Storage. ¿Creaste el bucket "logos"?: ' + uploadError.message)

        // Obtener la URL publica generada misteriosamente por supabase
        const { data: publicUrlData } = supabase.storage.from('logos').getPublicUrl(filePath)
        finalLogoUrl = publicUrlData.publicUrl
      }

      // 3. Logo 2 (Secundario)
      if (logo2Mode === 'cramm') {
        finalLogo2Url = '/logo_cramm.png'
      } else if (logo2Mode === 'url' && logo2UrlInput.trim()) {
        finalLogo2Url = logo2UrlInput.trim()
      } else if (logo2Mode === 'file' && logo2File) {
        setStatus({ type: 'loading', message: 'Procesando segundo archivos...' })
        const fileExt = logo2File.name.split('.').pop()
        const fileName = `logo2_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`
        const filePath = `${fileName}`

        const { error: uploadError } = await supabase.storage.from('logos').upload(filePath, logo2File)
        if (uploadError) throw new Error('Error al subir la segunda imagen al Storage: ' + uploadError.message)

        const { data: publicUrlData } = supabase.storage.from('logos').getPublicUrl(filePath)
        finalLogo2Url = publicUrlData.publicUrl
      }

      setStatus({ type: 'loading', message: 'Guardando datos...' })

      // 1. Guardar primero el Evento Base
      const payloadEvento = {
        nombre_evento: formData.nombre_evento,
        numero_evento: formData.numero_evento ? parseInt(formData.numero_evento) : null,
        disciplina: formData.disciplina,
        fecha: formData.fecha,
        ciudad: formData.ciudad,
        logo_url: finalLogoUrl, // Logo 1
        logo2_url: finalLogo2Url, // Nuevo Logo 2
        watermark_url: finalWatermarkUrl, // Marca de agua
        peleas_preliminares: 0, // Parche de retrocompatibilidad: Obligatorio para Supabase
        peleas_profesionales: 0 // Parche de retrocompatibilidad: Obligatorio para Supabase
      }

      let targetEventId = editingEventId;

      if (targetEventId) {
        // ACTUALIZAR EVENTO EXISTENTE EN SUPABASE
        const { data: updatedEventos, error: errUpdate } = await supabase
          .from('eventos')
          .update(payloadEvento)
          .eq('id', targetEventId)
          .select('id')
        if (errUpdate) throw errUpdate
        if (!updatedEventos || updatedEventos.length === 0) {
          throw new Error('No se actualizó el evento en Supabase (verifica la política RLS de UPDATE en la tabla "eventos").')
        }
        // Borrar peleas anteriores para reinsertar el nuevo conjunto de peleas
        const { error: errDelPeleas } = await supabase.from('peleas').delete().eq('evento_id', targetEventId)
        if (errDelPeleas) throw errDelPeleas
      } else {
        // CREAR NUEVO EVENTO EN SUPABASE
        const { data: dbEventos, error: errEventos } = await supabase.from('eventos').insert([payloadEvento]).select()
        if (errEventos) throw errEventos
        if (!dbEventos || dbEventos.length === 0) throw new Error("No se pudo obtener el ID del evento de Supabase.")
        targetEventId = dbEventos[0].id
      }

      // 2. Extraer TODA LA DATA de fightFormsData en un solo arreglo lineal (Flatten)
      const todasLasPeleasPayload = [];

      fightFormsData.forEach((grupoCategoria) => {
        grupoCategoria.forEach((pelea, indexLogico) => {
          todasLasPeleasPayload.push({
            evento_id: targetEventId,
            tipo_pelea: pelea.tipo_pelea, // "Amateur", "Kickboxing", "Profesional"
            orden: indexLogico + 1,       // 1, 2, 3 de su respectivo tipo
            rojo_nombre: pelea.rojo_nombre, rojo_apodo: pelea.rojo_apodo || null, rojo_apellido: pelea.rojo_apellido,
            azul_nombre: pelea.azul_nombre, azul_apodo: pelea.azul_apodo || null, azul_apellido: pelea.azul_apellido
          });
        });
      });

      if (todasLasPeleasPayload.length > 0) {
        const { data: dbPeleas, error: errPeleas } = await supabase.from('peleas').insert(todasLasPeleasPayload).select()
        if (errPeleas) throw errPeleas
      }

      // 3. ¡Éxito absoluto! Guardar ID y pasar a pantalla Permanente
      setSavedEventId(targetEventId)
      setEditingEventId(targetEventId)
      setStatus({ type: 'success', message: editingEventId ? '¡Evento Actualizado con Éxito!' : '¡Cartelera Subida y Procesada!' })
      setIsSuccess(true)

    } catch (err) {
      console.error("Error Paso Final:", err)
      setStatus({ type: 'error', message: 'Error al guardar en base de datos: ' + err.message })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }


  // --------- FUNCIÓN DE LIMPIEZA DE BASE DE DATOS ---------
  const cleanupEvento = async (eventoId) => {
    if (!eventoId) return
    // 1. Obtener el evento para extraer URLs de logos
    const { data: eventoData } = await supabase.from('eventos').select('logo_url, logo2_url, watermark_url').eq('id', eventoId).single()

    // 2. Borrar peleas asociadas
    const { error: errDelPeleas } = await supabase.from('peleas').delete().eq('evento_id', eventoId)
    if (errDelPeleas) throw errDelPeleas

    // 3. Borrar el evento
    const { data: deletedEventos, error: errDelEvento } = await supabase.from('eventos').delete().eq('id', eventoId).select('id')
    if (errDelEvento) throw errDelEvento
    if (!deletedEventos || deletedEventos.length === 0) {
      throw new Error('No se eliminó el evento en Supabase (verifica la política RLS de DELETE en la tabla "eventos").')
    }

    // 4. Borrar imágenes del Storage si fueron subidas (no URLs externas)
    if (eventoData) {
      const supabaseStorageBase = supabase.storage.from('logos')
      const urlsToDelete = [eventoData.logo_url, eventoData.logo2_url, eventoData.watermark_url]
        .filter(url => url && url.includes('/storage/v1/object/public/logos/'))
        .map(url => url.split('/storage/v1/object/public/logos/')[1])
      if (urlsToDelete.length > 0) {
        await supabaseStorageBase.remove(urlsToDelete)
      }
    }
  }

  const resetFormulario = () => {
    // Limpiar persistencia local y reiniciar formulario para un evento nuevo
    setSavedEventId(null)
    setEditingEventId(null)
    localStorage.removeItem('budo_app_data')
    setIsSuccess(false)
    setIsPrintMode(false)
    setIsResultMode(false)
    setIsControlMode(false)
    setIsChecklistMode(false)
    setIsHistoryMode(false)
    setPrintDesign(1)
    setStatus({ type: '', message: '' })
    const hoy = new Date().toLocaleDateString('en-CA')
    setFormData({ nombre_evento: '', numero_evento: '', disciplina: '', fecha: hoy, ciudad: '' })
    setLogoFile(null); setLogoUrlInput(''); setLogoMode('url');
    setLogo2File(null); setLogo2UrlInput(''); setLogo2Mode('url');
    setWatermarkFile(null); setWatermarkUrlInput(''); setWatermarkMode('url');
    setCategorias([{ id: Date.now(), tipo: '', cant: 1 }])
    setFightFormsData([])
    setFormErrors([])
    setCurrentStep(1)
    window.history.replaceState({}, '', window.location.pathname);
  }

  // ==========================================
  //                RENDERS
  // ==========================================

  // --- RENDERIZADOR MAGISTRAL DINÁMICO ---
  // Componente Tooltip de Validación
  const ValidationTooltip = ({ message }) => (
    <div className="absolute top-[calc(100%+8px)] left-1 z-[90] max-w-[calc(100vw-3rem)] animate-in fade-in slide-in-from-top-1 duration-200">
      <div className="relative bg-white border border-gray-200 rounded-lg shadow-[0_4px_12px_rgba(0,0,0,0.15)] py-2.5 px-3.5 flex items-center gap-2.5">
        {/* Triangulito */}
        <div className="absolute -top-1.5 left-4 w-3 h-3 bg-white border-l border-t border-gray-200 transform rotate-45"></div>
        {/* Icono Exclamación Naranja */}
        <div className="bg-[#ff9800] rounded-sm w-5 h-5 min-w-[20px] flex items-center justify-center text-white font-bold text-xs shadow-sm">!</div>
        <span className="text-[#333] text-sm sm:text-[13px] font-medium leading-snug">{message}</span>
      </div>
    </div>
  );

  const renderPeleasPaso = () => {
    // Calculamos qué grupo de categoría deberíamos renderizar basado en nuestro Step mágico.
    // Step 2 => Indice Grupo 0
    // Step 3 => Indice Grupo 1
    const indiceLogicoDeGrupo = currentStep - 2;
    const arrayPeleasDelPaso = fightFormsData[indiceLogicoDeGrupo];

    if (!arrayPeleasDelPaso) return null; // Defensive render if out of bounds

    const nombreCategoria = arrayPeleasDelPaso[0]?.tipo_pelea || 'Desconocida';

    // Averiguar si cerraremos final al dar Siguiente
    const isUltimoPaso = currentStep === (fightFormsData.length + 1);

    return (
      <div className="p-4 sm:p-8">

        {/* Cabecera Resumen */}
        <div className="mb-5 sm:mb-6 p-4 sm:p-5 bg-[#f8f9fa] border border-[#e1e8f0] border-l-4 border-l-[#b91d22] rounded-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="font-black uppercase text-[#b91d22] text-base sm:text-lg leading-tight">
              {formData.nombre_evento}{formData.numero_evento ? ` #${formData.numero_evento}` : ''}
            </span>
            <span className="bg-[#b91d22]/10 text-[#b91d22] text-xs font-extrabold px-2.5 py-1 rounded-full uppercase">
              {nombreCategoria} · {arrayPeleasDelPaso.length} {arrayPeleasDelPaso.length === 1 ? 'pelea' : 'peleas'}
            </span>
          </div>
          <p className="m-0 text-[#444] font-medium leading-relaxed text-sm sm:text-[15px]">
            Fecha: {formatFriendlyDate(formData.fecha)} · Sede: {formData.ciudad?.toUpperCase()} · Disciplina: {formData.disciplina || 'Varias'}
          </p>
        </div>

        <form onSubmit={proceedNextCategoryOrSave} autoComplete="off">
          <div className="space-y-6 sm:space-y-8">
            {arrayPeleasDelPaso.map((pelea, indexEnSuGrupo) => (
              <div key={`fight-card-${indexEnSuGrupo}`} className="bg-white border border-[#dfe6ee] rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.04)] overflow-hidden">

                <div className="bg-[#1e293b] text-white px-4 sm:px-5 py-3 flex items-center justify-between">
                  <h3 className="m-0 text-base sm:text-lg font-bold tracking-wide">
                    Pelea {nombreCategoria} #{indexEnSuGrupo + 1}
                  </h3>
                  <span className="text-xs font-bold text-slate-300 uppercase">#{indexEnSuGrupo + 1}</span>
                </div>

                <div className="p-4 sm:p-5 space-y-5 sm:space-y-6">
                  {/* ESQUINA ROJA */}
                  <div className="bg-red-50/40 border border-red-100 rounded-lg p-3.5 sm:p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-4 h-4 bg-[#e74c3c] rounded-sm shrink-0"></div>
                      <span className="font-bold text-[#991b1b] uppercase tracking-wide text-sm">Esquina Roja</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
                      <div>
                        <label className="block text-sm sm:text-xs font-semibold text-[#333] mb-1.5">Nombre *</label>
                        <input type="text" required
                          value={pelea.rojo_nombre}
                          onChange={(e) => handlePeleaChange(indiceLogicoDeGrupo, indexEnSuGrupo, 'rojo_nombre', e.target.value)}
                          placeholder="NOMBRE"
                          className="w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#e74c3c]/30 focus:border-[#e74c3c] bg-white transition-all uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-sm sm:text-xs font-semibold text-[#333] mb-1.5">Apellido *</label>
                        <input type="text" required
                          value={pelea.rojo_apellido}
                          onChange={(e) => handlePeleaChange(indiceLogicoDeGrupo, indexEnSuGrupo, 'rojo_apellido', e.target.value)}
                          placeholder="APELLIDO"
                          className="w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#e74c3c]/30 focus:border-[#e74c3c] bg-white transition-all uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-sm sm:text-xs font-semibold text-[#333] mb-1.5">Apodo (Opcional)</label>
                        <input type="text"
                          value={pelea.rojo_apodo}
                          onChange={(e) => handlePeleaChange(indiceLogicoDeGrupo, indexEnSuGrupo, 'rojo_apodo', e.target.value)}
                          placeholder="APODO"
                          className="w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#e74c3c]/30 focus:border-[#e74c3c] bg-white transition-all uppercase"
                        />
                      </div>
                    </div>
                  </div>

                  {/* ESQUINA AZUL */}
                  <div className="bg-blue-50/40 border border-blue-100 rounded-lg p-3.5 sm:p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-4 h-4 bg-[#3498db] rounded-sm shrink-0"></div>
                      <span className="font-bold text-[#1e40af] uppercase tracking-wide text-sm">Esquina Azul</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4">
                      <div>
                        <label className="block text-sm sm:text-xs font-semibold text-[#333] mb-1.5">Nombre *</label>
                        <input type="text" required
                          value={pelea.azul_nombre}
                          onChange={(e) => handlePeleaChange(indiceLogicoDeGrupo, indexEnSuGrupo, 'azul_nombre', e.target.value)}
                          placeholder="NOMBRE"
                          className="w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3498db]/30 focus:border-[#3498db] bg-white transition-all uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-sm sm:text-xs font-semibold text-[#333] mb-1.5">Apellido *</label>
                        <input type="text" required
                          value={pelea.azul_apellido}
                          onChange={(e) => handlePeleaChange(indiceLogicoDeGrupo, indexEnSuGrupo, 'azul_apellido', e.target.value)}
                          placeholder="APELLIDO"
                          className="w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3498db]/30 focus:border-[#3498db] bg-white transition-all uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-sm sm:text-xs font-semibold text-[#333] mb-1.5">Apodo (Opcional)</label>
                        <input type="text"
                          value={pelea.azul_apodo}
                          onChange={(e) => handlePeleaChange(indiceLogicoDeGrupo, indexEnSuGrupo, 'azul_apodo', e.target.value)}
                          placeholder="APODO"
                          className="w-full min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3498db]/30 focus:border-[#3498db] bg-white transition-all uppercase"
                        />
                      </div>
                    </div>
                  </div>

                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 sm:mt-10 flex flex-col items-center gap-3 border-t border-[#e1e8f0] pt-6">
            <button type="submit" disabled={status.type === 'loading'} className={`w-full sm:max-w-[360px] min-h-[52px] ${isUltimoPaso ? 'bg-[#b91d22] hover:bg-[#a0181d]' : 'bg-[#3a475a] hover:bg-[#2a3442]'} disabled:opacity-50 text-white border-none py-3.5 px-6 text-base font-bold rounded-lg cursor-pointer transition-colors shadow-sm tracking-wide`}>
              {status.type === 'loading' ? 'SUBIENDO ESPERE...' : (isUltimoPaso ? 'VER RESUMEN FINAL' : 'CONTINUAR SIGUIENTE CATEGORÍA')}
            </button>
            <button type="button" disabled={status.type === 'loading'} onClick={handleVolverAPasoAnterior} className="w-full sm:max-w-[360px] min-h-[48px] bg-white hover:bg-[#f8f9fa] text-[#333] border border-[#ccc] py-3 px-6 text-[15px] font-semibold rounded-lg cursor-pointer transition-colors shadow-sm">
              VOLVER ATRÁS
            </button>
          </div>
        </form>

      </div>
    )
  }

  // --- RENDERIZADO PANTALLA DE RESUMEN FINAL ---
  const renderResumenFinal = () => {
    let totalPeleasAbsolutas = 0;
    fightFormsData.forEach(g => totalPeleasAbsolutas += g.length);

    return (
      <div className="p-4 sm:p-8 bg-[#fefefe]">

        <div className="text-center mb-6 sm:mb-8">
          <h2 className="text-xl sm:text-2xl font-black text-[#111] uppercase tracking-wide mb-1.5">Revisión de tu Evento</h2>
          <p className="text-[#666] text-sm">Verifica que los datos capturados y la cartelera sean correctos.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-6 sm:mb-8">
          {/* Panel Izquierdo: General */}
          <div className="bg-[#f8f9fa] border border-[#e1e8f0] p-4 sm:p-5 rounded-xl shadow-sm">
            <h3 className="text-xs uppercase text-[#666] font-bold tracking-widest mb-3 flex items-center gap-2"><span className="material-symbols-outlined text-lg text-[#b91d22]">assignment</span> Datos Generales</h3>
            <ul className="text-base sm:text-[15px] text-[#222] space-y-2.5 list-none p-0 m-0">
              <li><strong>Nombre:</strong> {formData.nombre_evento} {formData.numero_evento ? `#${formData.numero_evento}` : ''}</li>
              <li><strong>Disciplina:</strong> {formData.disciplina || 'Varias'}</li>
              <li><strong>Fecha:</strong> {formatFriendlyDate(formData.fecha)}</li>
              <li><strong>Sede:</strong> {formData.ciudad}</li>
            </ul>
          </div>

          {/* Panel Derecho: Logos */}
          <div className="bg-[#f8f9fa] border border-[#e1e8f0] p-4 sm:p-5 rounded-xl shadow-sm">
            <h3 className="text-xs uppercase text-[#666] font-bold tracking-widest mb-3 flex items-center gap-2"><span className="material-symbols-outlined text-lg text-[#b91d22]">image</span> Elementos Gráficos</h3>
            <div className="grid grid-cols-3 gap-3 items-end">
              <div className="flex flex-col items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#444] text-center">Logo 1</span>
                <div className="w-full max-w-[100px] aspect-square border border-[#ccc] bg-white rounded-lg flex justify-center items-center overflow-hidden p-1.5">
                  {(logoMode === 'cramm' || (logoMode === 'url' && logoUrlInput) || (logoMode === 'file' && logoFile)) ?
                    <img src={logoMode === 'cramm' ? '/logo_cramm.png' : (logoMode === 'url' ? logoUrlInput : URL.createObjectURL(logoFile))} alt="L1" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-gray-400">Ninguno</span>}
                </div>
              </div>
              <div className="flex flex-col items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#444] text-center">Logo 2</span>
                <div className="w-full max-w-[100px] aspect-square border border-[#ccc] bg-white rounded-lg flex justify-center items-center overflow-hidden p-1.5">
                  {(logo2Mode === 'cramm' || (logo2Mode === 'url' && logo2UrlInput) || (logo2Mode === 'file' && logo2File)) ?
                    <img src={logo2Mode === 'cramm' ? '/logo_cramm.png' : (logo2Mode === 'url' ? logo2UrlInput : URL.createObjectURL(logo2File))} alt="L2" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-gray-400">Ninguno</span>}
                </div>
              </div>
              <div className="flex flex-col items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#444] text-center leading-tight">Marca agua</span>
                <div className="w-full max-w-[100px] aspect-square border border-[#ccc] bg-white rounded-lg flex justify-center items-center overflow-hidden p-1.5">
                  {(watermarkMode === 'cramm' || (watermarkMode === 'url' && watermarkUrlInput) || (watermarkMode === 'file' && watermarkFile)) ?
                    <img src={watermarkMode === 'cramm' ? '/logo_cramm.png' : (watermarkMode === 'url' ? watermarkUrlInput : URL.createObjectURL(watermarkFile))} alt="Watermark" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-gray-400">Ninguno</span>}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Panel Completo: Cartelera Extendida */}
        <div className="bg-white border text-left border-[#e1e8f0] rounded-xl shadow-sm overflow-hidden mb-8">
          <div className="bg-[#b91d22] text-white px-4 sm:px-5 py-3 flex justify-between items-center gap-2">
            <h3 className="text-sm sm:text-base font-bold uppercase tracking-wider m-0 flex items-center gap-2 min-w-0 truncate"><span className="material-symbols-outlined text-lg shrink-0">local_fire_department</span> Cartelera de Combates</h3>
            <span className="bg-white text-[#b91d22] text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0">{totalPeleasAbsolutas} {totalPeleasAbsolutas === 1 ? 'Combate' : 'Combates'}</span>
          </div>

          <div className="p-0">
            {fightFormsData.map((grupo, gIdx) => {
              if (!grupo || grupo.length === 0) return null;
              return (
                <div key={`resumen-cat-${gIdx}`} className="border-b border-[#eee] last:border-0">
                  <div className="bg-[#f8fafc] px-4 py-2.5 border-b border-[#eee] flex items-center justify-between gap-2">
                    <h4 className="m-0 text-[#333] text-sm font-bold uppercase tracking-wide flex items-center gap-2 min-w-0"><span className="material-symbols-outlined text-base text-[#b91d22] shrink-0">emoji_events</span> <span className="truncate">{grupo[0].tipo_pelea}</span></h4>
                    <span className="text-xs font-bold text-gray-600 whitespace-nowrap shrink-0">{grupo.length} {grupo.length === 1 ? 'Pelea' : 'Peleas'}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-0">
                    {grupo.map((pelea, pIdx) => (
                      <div key={`resumen-p-${gIdx}-${pIdx}`} className="p-4 border-b border-[#eee] sm:border-r md:[&:nth-child(3n)]:border-r-0 flex flex-col justify-center">
                        <div className="text-xs text-gray-500 font-bold mb-2 uppercase text-center w-full">Pelea #{pIdx + 1}</div>
                        <div className="flex items-center justify-between gap-2 text-[15px] sm:text-sm">
                          <div className="text-right flex-1 min-w-0">
                            <span className="block font-bold text-[#dc2626] uppercase break-words">{pelea.rojo_nombre} {pelea.rojo_apellido}</span>
                            {pelea.rojo_apodo && <span className="block text-xs text-gray-500 uppercase">'{pelea.rojo_apodo}'</span>}
                          </div>
                          <div className="text-center px-1.5 text-gray-400 font-black text-xs italic shrink-0">VS</div>
                          <div className="text-left flex-1 min-w-0">
                            <span className="block font-bold text-[#2563eb] uppercase break-words">{pelea.azul_nombre} {pelea.azul_apellido}</span>
                            {pelea.azul_apodo && <span className="block text-xs text-gray-500 uppercase">'{pelea.azul_apodo}'</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="mt-8 sm:mt-10 flex flex-col items-center gap-3 border-t border-[#e1e8f0] pt-6">
          <button type="button" disabled={status.type === 'loading'} onClick={handleSubmitFINAL} className="w-full sm:max-w-[400px] min-h-[52px] bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white border-none py-3.5 px-6 text-base font-black uppercase tracking-wider rounded-lg cursor-pointer transition-colors shadow-md">
            {status.type === 'loading' ? 'PROCESANDO...' : 'GUARDAR Y GENERAR TARJETAS'}
          </button>
          <button type="button" disabled={status.type === 'loading'} onClick={handleVolverAPasoAnterior} className="w-full sm:max-w-[400px] min-h-[48px] bg-white hover:bg-[#f8f9fa] text-[#333] border border-[#ccc] py-3 px-6 text-[15px] font-semibold rounded-lg cursor-pointer transition-colors shadow-sm">
            REGRESAR PARA CORREGIR ALGÚN ERROR
          </button>
        </div>
      </div>
    );
  }

  // --- RENDERIZADO TITULO TOP BAR ---
  const extractTopBarHelpText = () => {
    if (isSuccess) return 'Registro Guardado y Listo para Imprimir';
    if (currentStep === 1) return 'Paso 1: Datos Base y Categorías';

    const numeroPasosTotalesConfiguradosPorUsuario = fightFormsData.length;

    // Pantalla final añadida (Resumen)
    if (currentStep === numeroPasosTotalesConfiguradosPorUsuario + 2) return 'Paso Final: Verificación de Datos';

    // Es step dinámico (2, 3, etc)
    const numeroIndexCategoriaLlenando = currentStep - 1; // Base 1 context para usuario
    return `Etapa Formulario de Pelea: ${numeroIndexCategoriaLlenando} de ${numeroPasosTotalesConfiguradosPorUsuario}`;
  }

  const getSheetMetrics = (headerOffset = 140) => {
    const SHEET_W_PX = 205.9 * (96 / 25.4);
    const SHEET_H_PX = 269.4 * (96 / 25.4);
    const isMobile = viewportSize.w < 640;
    const availW = Math.max(260, viewportSize.w - (isMobile ? 16 : 48));
    const availH = Math.max(300, viewportSize.h - headerOffset - (isMobile ? 24 : 40));
    const scaleW = Math.min(1, availW / SHEET_W_PX);
    const scaleH = Math.min(1, availH / SHEET_H_PX);
    const fitScale = Math.min(scaleW, scaleH);
    return {
      scale: sheetZoomMode === 'fit' ? fitScale : 1,
      canToggleZoom: fitScale < 0.98,
    };
  };

  const getSingleCardMetrics = () => {
    const CARD_W_PX = (205.9 / 3) * (96 / 25.4);
    const CARD_H_PX = (269.4 / 3) * (96 / 25.4);
    const availW = Math.min(420, Math.max(260, viewportSize.w - 32));
    const scale = availW / CARD_W_PX;
    return {
      cardW: CARD_W_PX,
      cardH: CARD_H_PX,
      scale,
    };
  };

  // --- INYECTOR DE IMPRESIÓN (SOBREESCRIBE INTERFAZ SI ESTÁ ACTIVO) ---
  if (isPrintMode) {
    const flattenPeleas = [];
    fightFormsData.forEach((grupoCategoria) => {
      grupoCategoria.forEach((pelea, idx) => {
        flattenPeleas.push({ ...pelea, ordenEnCategoria: idx + 1 });
      });
    });

    const totalPaginas = Math.ceil(flattenPeleas.length / 9) || 1;
    const hojasHTML = [];
    const { scale: printSheetScale, canToggleZoom: canTogglePrintZoom } = getSheetMetrics(viewportSize.w < 640 ? 190 : 145);

    const logo1UrlFinal = logoMode === 'cramm' ? '/logo_cramm.png' : (logoMode === 'url' ? logoUrlInput : (logoFile ? URL.createObjectURL(logoFile) : null));
    const logo2UrlFinal = logo2Mode === 'cramm' ? '/logo_cramm.png' : (logo2Mode === 'url' ? logo2UrlInput : (logo2File ? URL.createObjectURL(logo2File) : null));
    const watermarkUrlFinal = watermarkMode === 'cramm' ? '/logo_cramm.png' : (watermarkMode === 'url' ? watermarkUrlInput : (watermarkFile ? URL.createObjectURL(watermarkFile) : null));
    const hasLogos = logo1UrlFinal || logo2UrlFinal;

    // Función auxiliar para ajustar el tamaño de fuente según la longitud del texto
    const getAdjustedFontSize = (text, baseSize, threshold = 25, minSize = 6) => {
      if (!text) return `${baseSize}px`;
      if (text.length > threshold) {
        const factor = (text.length - threshold) * 0.15;
        const newSize = Math.max(minSize, baseSize - factor);
        return `${newSize}px`;
      }
      return `${baseSize}px`;
    };

    const isMobileCardView = viewportSize.w < 640 && mobilePreviewMode === 'cards';
    const singleCard = getSingleCardMetrics();

    const renderJudgeCard = (pelea, cardKey) => (
                  <div key={cardKey} className={`w-full h-full min-w-0 min-h-0 flex flex-col text-[10px] font-sans box-border relative overflow-hidden bg-white isolate ${printDesign === 3 ? 'border-[3px] border-black pt-1.5 px-1.5 pb-0 print:border-black'
                    : 'border border-gray-400 pt-2 pb-1.5 px-3 print:border-[#111]'
                    }`}>
                    {watermarkUrlFinal && (
                      <div className="absolute inset-0 flex items-center justify-center opacity-[0.15] pointer-events-none z-0">
                        <img src={watermarkUrlFinal} alt="Watermark" className="max-w-[70%] max-h-[70%] object-contain mix-blend-multiply grayscale" />
                      </div>
                    )}
                    {/* SELECTOR MÚLTIPLE DE DISEÑOS */}
                    {printDesign === 1 && (
                      <div className="w-full h-full flex flex-col relative z-10">
                        {/* Cabecera Tarjeta */}
                        <div className="flex justify-between items-start mb-1">
                          <div className="w-[40%] flex justify-left items-center h-10 mt-0.5 gap-2 pl-0.5">
                            {hasLogos ?
                              <>
                                {logo1UrlFinal && <img src={logo1UrlFinal} alt="Logo 1" className="max-h-full w-auto max-w-[48%] object-contain mix-blend-multiply opacity-90 scale-125 transform origin-left" />}
                                {logo2UrlFinal && <img src={logo2UrlFinal} alt="Logo 2" className="max-h-full w-auto max-w-[48%] object-contain mix-blend-multiply opacity-90 scale-125 transform origin-left" />}
                              </>
                              :
                              <div className="bg-gray-200 text-[#555] font-black text-[8px] flex items-center justify-center p-1 px-2 uppercase text-center rounded-[2px] w-full max-w-[50px] leading-tight">Logo<br />CRAMM</div>
                            }
                          </div>
                          <div className="w-[60%] text-right font-bold text-[#111] leading-tight flex flex-col items-end pt-0.5">
                            <span className="uppercase mb-0.5" style={{ fontSize: getAdjustedFontSize(formData.nombre_evento, 9, 20, 6.5) }}>{formData.nombre_evento} {formData.numero_evento ? ` ${formData.numero_evento}` : ''}</span>
                            <span className="uppercase" style={{ fontSize: '8px' }}>{formatFriendlyDate(formData.fecha)}</span>
                            <span className="uppercase" style={{ fontSize: getAdjustedFontSize(formData.ciudad, 8, 20, 6) }}>{formData.ciudad}</span>
                            <span className="uppercase" style={{ fontSize: '8px' }}>{pelea.tipo_pelea} {pelea.ordenEnCategoria}</span>
                          </div>
                        </div>

                        <div className="text-center font-black tracking-widest mb-1 mt-0.5 uppercase text-[#111] text-[12px]">{formData.disciplina || 'STRIKING'}</div>

                        {/* Nombres Box Clasico */}
                        <div className="flex justify-center items-center gap-1 w-full mb-1 px-1">
                          <div className="w-[45%] h-[20px] bg-white border border-red-600 flex items-center relative box-border print:border-red-600 print:-webkit-print-color-adjust: exact">
                            <div className="absolute left-0 top-0 bottom-0 w-2.5 bg-red-600 print:bg-red-600"></div>
                            <div className="pl-4 pr-1 text-center font-bold uppercase text-[9px] truncate w-full whitespace-nowrap overflow-hidden text-black">
                              {pelea.rojo_apellido || '\u00A0'}
                            </div>
                          </div>
                          <div className="w-[10%] text-center text-[7px] font-black text-black">VS</div>
                          <div className="w-[45%] h-[20px] bg-white border border-blue-600 flex items-center relative box-border print:border-blue-600 print:-webkit-print-color-adjust: exact">
                            <div className="absolute right-0 top-0 bottom-0 w-2.5 bg-blue-600 print:bg-blue-600"></div>
                            <div className="pr-4 pl-1 text-center font-bold uppercase text-[9px] truncate w-full whitespace-nowrap overflow-hidden text-black">
                              {pelea.azul_apellido || '\u00A0'}
                            </div>
                          </div>
                        </div>

                        <div className="flex-1 px-4 mt-0.5">
                          <div className="grid grid-cols-[1fr_30px_1fr] gap-2 items-center h-full pb-1">
                            <div className="flex flex-col gap-1 h-full pt-0.5">
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full mt-1 bg-white print:-webkit-print-color-adjust: exact"></div>
                            </div>
                            <div className="flex flex-col gap-1 font-black text-[8px] text-black text-center h-full pt-0.5 justify-start">
                              <div className="h-[18px] flex items-center justify-center">R1</div>
                              <div className="h-[18px] flex items-center justify-center">R2</div>
                              <div className="h-[18px] flex items-center justify-center">R3</div>
                              <div className="h-[18px] flex items-center justify-center">R4</div>
                              <div className="h-[18px] flex items-center justify-center mt-1 leading-none text-[6.5px]">TOTAL</div>
                            </div>
                            <div className="flex flex-col gap-1 h-full pt-0.5">
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full bg-white print:-webkit-print-color-adjust: exact"></div>
                              <div className="border border-[#111] h-[18px] w-full mt-1 bg-white print:-webkit-print-color-adjust: exact"></div>
                            </div>
                          </div>
                        </div>

                        <div className="w-full mt-auto mb-0 flex flex-col justify-end">
                          <div className="flex justify-center gap-2 mb-3 mt-1">
                            <div className="border border-[#111] px-2 py-0.5 font-bold text-[8px] text-[#111] leading-none bg-white print:-webkit-print-color-adjust: exact">K.O</div>
                            <div className="border border-[#111] px-2 py-0.5 font-bold text-[8px] text-[#111] leading-none bg-white print:-webkit-print-color-adjust: exact">T.K.O</div>
                            <div className="border border-[#111] px-1.5 py-0.5 font-bold text-[8px] text-[#111] leading-none bg-white print:-webkit-print-color-adjust: exact">T.K.O.M</div>
                          </div>
                          <div className="font-extrabold text-[8px] text-black uppercase text-left ml-1 mt-0.5">NOMBRE DEL JUEZ</div>
                        </div>
                      </div>
                    )}

                    {/* DISEÑO 2: MINIMALISTA LÍNEAS */}
                    {printDesign === 2 && (
                      <div className="w-full h-full flex flex-col px-1 justify-between pb-1 relative z-10">
                        <div>
                          <div className="flex justify-between items-center mb-0 border-b border-black pb-1">
                            <div className="w-[30%] flex gap-1.5 h-7">
                              {hasLogos ?
                                <>
                                  {logo1UrlFinal && <img src={logo1UrlFinal} alt="Logo 1" className="h-full w-auto max-w-[48%] object-contain mix-blend-multiply opacity-80" />}
                                  {logo2UrlFinal && <img src={logo2UrlFinal} alt="Logo 2" className="h-full w-auto max-w-[48%] object-contain mix-blend-multiply opacity-80" />}
                                </>
                                :
                                <div className="font-serif italic text-gray-400 text-[10px]">CRAMM</div>
                              }
                            </div>
                            <div className="w-[70%] text-right font-medium flex flex-col justify-end pt-0.5">
                              <div className="font-bold text-black uppercase tracking-wider mb-0.5" style={{ fontSize: getAdjustedFontSize(formData.nombre_evento, 8, 20, 6) }}>{formData.nombre_evento} {formData.numero_evento ? ` ${formData.numero_evento}` : ''}</div>
                              <div className="text-black tracking-widest uppercase" style={{ fontSize: getAdjustedFontSize(formData.ciudad, 7, 25, 5) }}>{formatFriendlyDate(formData.fecha)} | {formData.ciudad}</div>
                              <div className="text-[9px] text-[#333] tracking-widest uppercase mt-0.5 font-bold min-h-[13px]">
                                {pelea.tipo_pelea || pelea.ordenEnCategoria ? `${pelea.tipo_pelea} ${pelea.ordenEnCategoria}` : '\u00A0'}
                              </div>
                            </div>
                          </div>

                          <div className="text-center font-bold tracking-[0.2em] mb-1 mt-1 uppercase text-[#222] text-[12px]">
                            {formData.disciplina || 'STRIKING'}
                          </div>

                          <div className="w-full flex justify-between px-2 mb-1">
                            <div className="w-[45%] border-b-2 border-red-500 pb-0.5 text-center font-bold uppercase text-[9px] text-[#222] print:border-red-500 print:-webkit-print-color-adjust: exact overflow-hidden truncate min-h-[18px]">
                              {pelea.rojo_apellido || '\u00A0'}
                            </div>
                            <div className="w-[10%] text-center font-bold text-[7px] text-black self-end pb-0.5">vs</div>
                            <div className="w-[45%] border-b-2 border-blue-500 pb-0.5 text-center font-bold uppercase text-[9px] text-[#222] print:border-blue-500 print:-webkit-print-color-adjust: exact overflow-hidden truncate min-h-[18px]">
                              {pelea.azul_apellido || '\u00A0'}
                            </div>
                          </div>
                        </div>

                        <div className="flex-1 px-3 mt-1 mb-1 flex flex-col justify-center">
                          <div className="grid grid-cols-[1fr_30px_1fr] gap-x-3 gap-y-2 items-center">
                            <div className="flex flex-col gap-2 justify-center">
                              {['R1', 'R2', 'R3', 'R4', 'TOTAL'].map((r, i) => <div key={i} className={`border-b ${i === 4 ? 'border-[#000] border-b-2 mt-1.5' : 'border-black'} h-[14px] w-full`}></div>)}
                            </div>
                            <div className="flex flex-col gap-2 font-bold text-[8px] text-black text-center justify-center">
                              {['R1', 'R2', 'R3', 'R4', 'TOTAL'].map((r, i) => <div key={i} className={`h-[14px] flex items-end justify-center ${i === 4 ? 'mt-1.5 font-bold text-black text-[6.5px]' : ''}`}>{r}</div>)}
                            </div>
                            <div className="flex flex-col gap-2 justify-center">
                              {['R1', 'R2', 'R3', 'R4', 'TOTAL'].map((r, i) => <div key={i} className={`border-b ${i === 4 ? 'border-[#000] border-b-2 mt-1.5' : 'border-black'} h-[14px] w-full`}></div>)}
                            </div>
                          </div>
                        </div>

                        <div className="w-full mt-auto flex flex-col items-center">
                          <div className="flex gap-4 mb-3">
                            {['K.O', 'T.K.O', 'T.K.O.M'].map((x, i) => (
                              <div key={i} className="flex items-center gap-1"><div className="w-2h-[10px] rounded-sm border border-black h-2.5 w-2.5"></div><span className="text-[7px] text-black font-bold">{x}</span></div>
                            ))}
                          </div>
                          <div className="w-full px-2 mt-0.5">
                            <div className="border-b border-black w-full mb-1"></div>
                            <div className="font-bold text-[7px] text-black uppercase text-center tracking-widest">NOMBRE DEL JUEZ</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* DISEÑO 3: AGRESIVO / ESTILO MMA */}
                    {printDesign === 3 && (
                      <div className="w-full h-full flex flex-col text-black print:-webkit-print-color-adjust: exact print:bg-white box-border justify-between relative z-10">
                        <div>
                          <div className="flex justify-between items-center mb-1 border-b-[2px] border-black pb-1 pt-0.5">
                            <div className="w-[35%] flex justify-start items-center h-9 gap-2">
                              {hasLogos ?
                                <>
                                  {logo1UrlFinal && <img src={logo1UrlFinal} alt="Logo 1" className="h-full w-auto max-w-[45%] object-contain object-left mix-blend-multiply opacity-100 scale-[1.10] origin-left" />}
                                  {logo2UrlFinal && <img src={logo2UrlFinal} alt="Logo 2" className="h-full w-auto max-w-[45%] object-contain object-left mix-blend-multiply opacity-100 scale-[1.10] origin-left" />}
                                </>
                                :
                                <div className="font-black italic text-black text-[12px]">CRAMM</div>
                              }
                            </div>
                            <div className="text-right flex-1 flex flex-col items-end pt-0.5 justify-center">
                              <div className="font-black uppercase text-black leading-none mb-0.5" style={{ fontSize: getAdjustedFontSize(formData.nombre_evento, 8, 20, 6) }}>{formData.nombre_evento} {formData.numero_evento ? ` ${formData.numero_evento}` : ''}</div>
                              <div className="font-black uppercase text-[#d32f2f] tracking-tighter mix-blend-multiply mb-0.5 leading-none text-[12px] text-center w-full">
                                {formData.disciplina || 'STRIKING'}
                              </div>
                              <div className="text-black font-extrabold uppercase tracking-widest mb-0.5" style={{ fontSize: getAdjustedFontSize(formData.ciudad, 6, 25, 5) }}>
                                {formData.ciudad} - {formatFriendlyDate(formData.fecha)}
                              </div>
                              <div className="font-bold text-[6px] text-black uppercase tracking-widest bg-yellow-400 inline-flex items-center justify-center px-1.5 pt-px print:bg-yellow-400 print:-webkit-print-color-adjust: exact border border-black shadow-[1px_1px_0px_#000] h-[11px] min-w-[40px]">
                                {pelea.tipo_pelea || pelea.ordenEnCategoria ? `${pelea.tipo_pelea} ${pelea.ordenEnCategoria}` : '\u00A0'}
                              </div>
                            </div>
                          </div>

                          <div className="flex w-full mt-1 justify-center gap-1.5">
                            <div className="w-[45%] bg-[#d32f2f] text-white px-0.5 py-1 text-center font-black uppercase text-[9px] tracking-wider truncate print:bg-[#d32f2f] print:-webkit-print-color-adjust: exact border-[2px] border-black print:border-black shadow-[1.5px_1.5px_0px_#000] min-h-[21px]">
                              {pelea.rojo_apellido || '\u00A0'}
                            </div>
                            <div className="w-[10%] text-center text-[8px] font-black text-black self-center italic leading-none pt-0.5">VS</div>
                            <div className="w-[45%] bg-[#1976d2] text-white px-0.5 py-1 text-center font-black uppercase text-[9px] tracking-wider truncate print:bg-[#1976d2] print:-webkit-print-color-adjust: exact border-[2px] border-black print:border-black shadow-[1.5px_1.5px_0px_#000] min-h-[21px]">
                              {pelea.azul_apellido || '\u00A0'}
                            </div>
                          </div>
                        </div>

                        <div className="flex-1 mt-1.5 flex flex-col justify-center gap-1.5 px-1">
                          {['R1', 'R2', 'R3', 'R4'].map((r, i) => (
                            <div key={i} className="grid grid-cols-[1fr_30px_1fr] gap-x-3 items-center">
                              <div className="border-[2px] border-black bg-white h-[17px] w-full shadow-[1.5px_1.5px_0px_#000] print:border-black print:-webkit-print-color-adjust: exact"></div>
                              <div className="h-[17px] bg-black text-white flex items-center justify-center rounded-sm text-[9px] font-black print:bg-black print:text-white print:-webkit-print-color-adjust: exact tracking-tighter">{r}</div>
                              <div className="border-[2px] border-black bg-white h-[17px] w-full shadow-[1.5px_1.5px_0px_#000] print:border-black print:-webkit-print-color-adjust: exact"></div>
                            </div>
                          ))}
                          <div className="grid grid-cols-[1fr_30px_1fr] gap-x-3 items-center mt-0.5">
                            <div className="border-[2px] border-black bg-white h-[17px] w-full shadow-[2.5px_2.5px_0px_#000] print:border-black print:-webkit-print-color-adjust: exact"></div>
                            <div className="h-[17px] bg-black text-white flex items-center justify-center rounded-sm text-[5px] font-black leading-none print:bg-black print:text-white print:-webkit-print-color-adjust: exact px-px">TOTAL</div>
                            <div className="border-[2px] border-black bg-white h-[17px] w-full shadow-[2.5px_2.5px_0px_#000] print:border-black print:-webkit-print-color-adjust: exact"></div>
                          </div>
                        </div>

                        <div className="w-[calc(100%+12px)] mt-auto mx-[-6px] flex flex-col px-3 border-t-[2px] border-black pt-1.5 pb-1.5 bg-gray-50 print:bg-gray-50 print:-webkit-print-color-adjust: exact">
                          <div className="flex gap-2 w-full justify-center mb-3">
                            {['K.O', 'T.K.O', 'T.K.O.M'].map((x, i) => (
                              <div key={i} className="bg-white border-2 border-black px-1.5 py-0.5 font-black text-[7px] text-black shadow-[1.5px_1.5px_0px_#000] print:-webkit-print-color-adjust: exact">{x}</div>
                            ))}
                          </div>
                          <div className="w-full flex justify-between items-end px-1 mt-0.5">
                            <div className="font-extrabold text-[7px] text-black uppercase">NOMBRE DEL JUEZ</div>
                            <div className="border-b-[2px] border-black w-28 border-solid"></div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
    );

    const emptyPelea = { tipo_pelea: '', ordenEnCategoria: '', rojo_nombre: '', rojo_apellido: '', azul_nombre: '', azul_apellido: '' };

    for (let i = 0; i < totalPaginas; i++) {
      const peleasPagina = flattenPeleas.slice(i * 9, (i + 1) * 9);

      hojasHTML.push(
        <div key={`pagina-${i}`} className="sheet-scale-outer" style={{ '--sheet-scale': printSheetScale }}>
          <div className="sheet-scale-inner">
            <div className="hoja-impresion-carta border border-[#ccc] print:border-0">
              {Array.from({ length: 9 }).map((_, indexCelda) => {
                const pelea = peleasPagina[indexCelda] || emptyPelea;
                return renderJudgeCard(pelea, `celda-${i}-${indexCelda}`);
              })}
            </div>
          </div>
        </div>
      );
    }

    const cardsForMobile = flattenPeleas.length > 0 ? flattenPeleas : [emptyPelea];
    const mobileCardsHTML = cardsForMobile.map((pelea, idx) => (
      <div key={`mobile-judge-${idx}`} className="flex flex-col items-center gap-2">
        <div className="w-full max-w-[420px] flex items-center justify-between px-1 text-xs font-bold text-gray-200">
          <span>{flattenPeleas.length > 0 ? `Combate #${idx + 1} de ${flattenPeleas.length}` : 'Plantilla de ejemplo'}</span>
          {pelea.tipo_pelea && (
            <span className="bg-black/40 border border-white/15 px-2.5 py-0.5 rounded-full uppercase text-[11px]">
              {pelea.tipo_pelea} {pelea.ordenEnCategoria}
            </span>
          )}
        </div>
        <div
          className="rounded-sm shadow-xl overflow-hidden bg-white"
          style={{ width: `${singleCard.cardW * singleCard.scale}px`, height: `${singleCard.cardH * singleCard.scale}px` }}
        >
          <div style={{ width: `${singleCard.cardW}px`, height: `${singleCard.cardH}px`, transform: `scale(${singleCard.scale})`, transformOrigin: 'top left' }}>
            {renderJudgeCard(pelea, `mobile-card-${idx}`)}
          </div>
        </div>
      </div>
    ));

    return (
      <div className="impresion-preview-wrapper bg-gray-500 font-sans min-h-screen print:bg-white print:min-h-0 print:p-0">
        <div className="no-print sticky top-0 bg-gray-800 text-white flex flex-col z-50 shadow-md">
          <div className="flex flex-col sm:flex-row justify-between items-center p-3 gap-2.5 border-b border-gray-700">
            <div className="flex items-center justify-between w-full sm:w-auto gap-2 min-w-0">
              <div className="text-left min-w-0">
                <h2 className="m-0 text-base sm:text-base font-bold sm:ml-2 whitespace-nowrap">
                  <span className="sm:hidden">Jueces</span>
                  <span className="hidden sm:inline">Tarjetas de Jueces</span>
                </h2>
                <p className="text-xs text-gray-300 sm:ml-2 mt-0.5 hidden sm:block">
                  Escoge el diseño deseado. En impresión, activa "Gráficos de fondo" y usa tamaño Carta.
                </p>
              </div>
              <div className="flex sm:hidden gap-2 shrink-0">
                <button onClick={() => setIsPrintMode(false)} className="bg-gray-600 hover:bg-gray-500 min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-bold text-white transition-colors cursor-pointer border-none">Volver</button>
                <button onClick={() => window.print()} className="bg-[#b91d22] hover:bg-[#a0181d] min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-bold text-white transition-colors shadow-lg cursor-pointer border-none flex items-center gap-1"><span className="material-symbols-outlined text-[18px]">print</span> Imprimir</button>
              </div>
            </div>

            {viewportSize.w < 640 && (
              <div className="w-full flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 bg-gray-900 p-1 rounded-lg flex-1 border border-gray-700">
                  <button
                    type="button"
                    onClick={() => setMobilePreviewMode('cards')}
                    className={`min-h-[36px] px-2 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${mobilePreviewMode === 'cards' ? 'bg-[#b91d22] text-white shadow-sm' : 'text-gray-300'}`}
                  >
                    Vista Tarjetas
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePreviewMode('sheet')}
                    className={`min-h-[36px] px-2 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${mobilePreviewMode === 'sheet' ? 'bg-[#b91d22] text-white shadow-sm' : 'text-gray-300'}`}
                  >
                    Hoja Carta ({totalPaginas})
                  </button>
                </div>
                {mobilePreviewMode === 'sheet' && canTogglePrintZoom && (
                  <button
                    type="button"
                    onClick={() => setSheetZoomMode(prev => prev === 'fit' ? 'width' : 'fit')}
                    className="bg-gray-700 hover:bg-gray-600 min-h-[44px] px-3 rounded-lg text-xs font-bold text-gray-100 cursor-pointer border border-gray-600 flex items-center gap-1 shrink-0"
                  >
                    <span className="material-symbols-outlined text-base">{sheetZoomMode === 'fit' ? 'zoom_in' : 'fit_screen'}</span>
                    {sheetZoomMode === 'fit' ? '100%' : 'Ajustar'}
                  </button>
                )}
              </div>
            )}

            <div className="hidden sm:flex flex-wrap justify-center gap-2 shrink-0">
              {canTogglePrintZoom && (
                <button
                  type="button"
                  onClick={() => setSheetZoomMode(prev => prev === 'fit' ? 'width' : 'fit')}
                  className="bg-gray-700 hover:bg-gray-600 px-3 py-2 rounded text-xs font-semibold text-gray-100 transition-colors cursor-pointer border border-gray-600 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-sm">{sheetZoomMode === 'fit' ? 'zoom_in' : 'fit_screen'}</span>
                  {sheetZoomMode === 'fit' ? 'Tamaño real' : 'Ajustar hoja'}
                </button>
              )}
              <button onClick={() => setIsPrintMode(false)} className="bg-gray-600 hover:bg-gray-500 px-4 py-2 rounded text-sm font-bold text-white transition-colors cursor-pointer border-none">Volver</button>
              <button onClick={() => window.print()} className="bg-[#b91d22] hover:bg-[#a0181d] px-6 py-2 rounded text-sm font-bold text-white transition-colors shadow-lg cursor-pointer border-none flex items-center gap-1.5"><span className="material-symbols-outlined text-base">print</span> IMPRIMIR AHORA</button>
            </div>
          </div>

          {/* Opciones de Plantilla */}
          <div className="bg-gray-900 py-2 px-3 sm:px-5 flex flex-wrap justify-center items-center gap-2 sm:gap-5 shadow-inner">
            <span className="font-bold text-xs text-gray-400 uppercase tracking-widest hidden sm:inline">Modelo de Hoja:</span>
            <div className="grid grid-cols-3 sm:flex gap-1.5 sm:gap-4 w-full sm:w-auto">
              {[
                { id: 1, short: '1. Clásico', full: '1. Clásico' },
                { id: 2, short: '2. Minimal', full: '2. Premium Minimalista' },
                { id: 3, short: '3. Agresivo', full: '3. Agresivo Oscuro' },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setPrintDesign(d.id)}
                  className={`min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${printDesign === d.id
                    ? 'bg-[#b91d22] sm:bg-white/10 text-white border border-red-400/50'
                    : 'bg-gray-800 sm:bg-transparent text-gray-300 border border-gray-700 sm:border-transparent hover:text-white'
                    }`}
                >
                  <span className="sm:hidden">{d.short}</span>
                  <span className="hidden sm:inline">{d.full}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {isMobileCardView && (
          <div className="no-print py-5 px-4 space-y-6">
            {mobileCardsHTML}
          </div>
        )}

        <div className={`${isMobileCardView ? 'hidden ' : ''}print-sheets-container py-5 sm:py-8 px-2 sm:px-6 overflow-x-auto print:overflow-visible print:p-0 print:m-0`}>
          {hojasHTML}
        </div>
      </div>
    );
  }

  if (isChecklistMode) {
    const logo1UrlFinal = logoMode === 'cramm' ? '/logo_cramm.png' : (logoMode === 'url' ? logoUrlInput : (logoFile ? URL.createObjectURL(logoFile) : null));
    const logo2UrlFinal = logo2Mode === 'cramm' ? '/logo_cramm.png' : (logo2Mode === 'url' ? logo2UrlInput : (logo2File ? URL.createObjectURL(logo2File) : null));

    const flattenPeleas = [];
    fightFormsData.forEach((grupoCategoria) => {
      grupoCategoria.forEach((pelea, idx) => {
        flattenPeleas.push({ ...pelea, ordenEnCategoria: idx + 1 });
      });
    });

    const checkItems = [
      { label: 'Revisión de Pies y Manos', required: true },
      { label: 'Vendaje', required: true },
      { label: 'Equipo de Protección', required: false },
    ];

    // Agrupar en bloques de 7 para paginación
    const peleasPorPagina = 7;
    const paginas = [];
    for (let i = 0; i < flattenPeleas.length; i += peleasPorPagina) {
      paginas.push(flattenPeleas.slice(i, i + peleasPorPagina));
    }

    return (
      <div className="checklist-mode-wrapper bg-gray-100 min-h-screen print:bg-white print:min-h-0 print:p-0">
        {/* Nav Bar */}
        <div className="no-print sticky top-0 bg-[#1a1a1a] text-white flex justify-between items-center p-3 sm:p-4 z-[100] shadow-lg border-b border-red-600 gap-2">
          <h2 className="m-0 font-black text-base sm:text-lg tracking-wide sm:tracking-widest text-red-500 uppercase whitespace-nowrap">
            <span className="sm:hidden">Chequeo</span>
            <span className="hidden sm:inline">Lista de Chequeo</span>
          </h2>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setIsChecklistMode(false)} className="bg-gray-700 hover:bg-gray-600 min-h-[40px] px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-sm uppercase cursor-pointer border-none text-white whitespace-nowrap">Volver</button>
            <button onClick={() => window.print()} className="bg-red-600 hover:bg-red-700 min-h-[40px] px-4 sm:px-6 py-2 rounded-lg font-black text-white shadow-[0_3px_0_#991b1b] active:translate-y-px active:shadow-none transition-all flex items-center gap-1.5 text-sm uppercase cursor-pointer border-none whitespace-nowrap">
              <span className="material-symbols-outlined text-[18px]">print</span> Imprimir
            </button>
          </div>
        </div>

        <div className="py-4 sm:py-8 px-3 sm:px-4 print:p-0 print:m-0 print-container">
          {paginas.map((grupo, pIdx) => (
            <div key={`page-${pIdx}`} className={`checklist-page ${pIdx > 0 ? 'print:pt-4' : ''} ${pIdx < paginas.length - 1 ? 'print:break-after-page mb-8 sm:mb-10 print:mb-0' : ''}`}>
              {/* Header imprimible - Se repite en cada página */}
              <div className="bg-white border-2 border-black p-3 sm:p-5 print:p-3 mb-4 sm:mb-6 print:mb-3 rounded-md shadow-sm flex items-center justify-between gap-2.5">
                <div className="w-12 h-12 sm:w-[110px] sm:h-[85px] print:w-[90px] print:h-[65px] flex items-center justify-center shrink-0">
                  {logo1UrlFinal && <img src={logo1UrlFinal} alt="L1" className="max-h-full max-w-full object-contain" />}
                </div>
                <div className="text-center min-w-0 flex-1">
                  <h1 className="text-base sm:text-xl print:text-lg font-black text-black uppercase mb-1 leading-tight">{formData.nombre_evento} {formData.numero_evento ? `#${formData.numero_evento}` : ''}</h1>
                  <p className="text-xs sm:text-sm print:text-xs font-bold text-gray-600 uppercase tracking-wide sm:tracking-widest">{formatFriendlyDate(formData.fecha)} | {formData.ciudad}</p>
                  <div className="mt-2 text-xs print:text-[10px] font-black text-red-600 border border-red-600 inline-block px-3 sm:px-4 py-1 print:py-0.5 rounded-sm uppercase">
                    Lista de Chequeo {paginas.length > 1 ? `(Pág. ${pIdx + 1}/${paginas.length})` : ''}
                  </div>
                </div>
                <div className="w-12 h-12 sm:w-[110px] sm:h-[85px] print:w-[90px] print:h-[65px] flex items-center justify-center shrink-0">
                  {logo2UrlFinal && <img src={logo2UrlFinal} alt="L2" className="max-h-full max-w-full object-contain" />}
                </div>
              </div>

              {/* Grid de tarjetas por pelea */}
              <div className="flex flex-col gap-3 sm:gap-2 print:gap-1.5">
                {grupo.map((pelea, idxInGroup) => {
                  const globalIdx = pIdx * peleasPorPagina + idxInGroup;
                  return (
                    <div key={`checklist-${globalIdx}`} className="bg-white border-2 border-black rounded-sm overflow-hidden print:break-inside-avoid">
                      {/* Header pelea */}
                      <div className="bg-black text-white px-3.5 sm:px-4 py-2 sm:py-1.5 print:py-1 flex justify-between items-center">
                        <span className="font-bold text-sm sm:text-[13px] print:text-[13px] uppercase tracking-wider truncate mr-2">{pelea.tipo_pelea}</span>
                        <span className="bg-red-600 px-2.5 py-0.5 text-xs print:text-[11px] font-black italic whitespace-nowrap">PELEA #{globalIdx + 1}</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 divide-y-2 md:divide-y-0 md:divide-x-2 print:divide-y-0 print:divide-x-2 divide-black">
                        {/* Esquina Roja */}
                        <div className="p-3 sm:p-2.5 print:p-2">
                          <div className="flex items-center gap-2 mb-2 print:mb-1">
                            <div className="w-3.5 h-3.5 print:w-3 print:h-3 bg-red-600 rounded-sm shrink-0"></div>
                            <span className="font-black text-[15px] sm:text-sm print:text-[13px] text-red-700 uppercase truncate">{pelea.rojo_nombre} {pelea.rojo_apellido}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:flex-wrap print:flex-row print:flex-wrap gap-y-2 sm:gap-x-4 sm:gap-y-1.5 print:gap-x-4 print:gap-y-1">
                            {checkItems.map((item) => (
                              <div key={item.label} className="flex items-center gap-2.5">
                                <div className="w-5 h-5 border-2 border-gray-500 rounded-sm shrink-0"></div>
                                <span className="text-[13px] sm:text-xs print:text-[10px] font-bold uppercase text-gray-800 print:text-gray-700">
                                  {item.label}
                                  {!item.required && <span className="text-gray-500 normal-case font-normal ml-1">(opcional)</span>}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Esquina Azul */}
                        <div className="p-3 sm:p-2.5 print:p-2">
                          <div className="flex items-center gap-2 mb-2 print:mb-1">
                            <div className="w-3.5 h-3.5 print:w-3 print:h-3 bg-blue-600 rounded-sm shrink-0"></div>
                            <span className="font-black text-[15px] sm:text-sm print:text-[13px] text-blue-700 uppercase truncate">{pelea.azul_nombre} {pelea.azul_apellido}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:flex-wrap print:flex-row print:flex-wrap gap-y-2 sm:gap-x-4 sm:gap-y-1.5 print:gap-x-4 print:gap-y-1">
                            {checkItems.map((item) => (
                              <div key={item.label} className="flex items-center gap-2.5">
                                <div className="w-5 h-5 border-2 border-gray-500 rounded-sm shrink-0"></div>
                                <span className="text-[13px] sm:text-xs print:text-[10px] font-bold uppercase text-gray-800 print:text-gray-700">
                                  {item.label}
                                  {!item.required && <span className="text-gray-500 normal-case font-normal ml-1">(opcional)</span>}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isControlMode) {
    const logo1UrlFinal = logoMode === 'cramm' ? '/logo_cramm.png' : (logoMode === 'url' ? logoUrlInput : (logoFile ? URL.createObjectURL(logoFile) : null));
    const logo2UrlFinal = logo2Mode === 'cramm' ? '/logo_cramm.png' : (logo2Mode === 'url' ? logo2UrlInput : (logo2File ? URL.createObjectURL(logo2File) : null));
    const watermarkUrlFinal = watermarkMode === 'cramm' ? '/logo_cramm.png' : (watermarkMode === 'url' ? watermarkUrlInput : (watermarkFile ? URL.createObjectURL(watermarkFile) : null));

    const flattenPeleas = [];
    fightFormsData.forEach((grupoCategoria) => {
      grupoCategoria.forEach((pelea, idx) => {
        flattenPeleas.push({ ...pelea, ordenEnCategoria: idx + 1 });
      });
    });

    return (
      <div className="control-mode-wrapper bg-gray-100 min-h-screen print:bg-white print:min-h-0 print:p-0">
        <div className="no-print sticky top-0 bg-[#1a1a1a] text-white flex justify-between items-center p-3 sm:p-4 z-[100] shadow-lg border-b border-red-600 gap-2">
          <h2 className="m-0 font-black text-base sm:text-lg tracking-wide sm:tracking-widest text-red-500 uppercase whitespace-nowrap">
            <span className="sm:hidden">Control</span>
            <span className="hidden sm:inline">Control de Resultados</span>
          </h2>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setIsControlMode(false)} className="bg-gray-700 hover:bg-gray-600 min-h-[40px] px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-sm uppercase cursor-pointer border-none text-white whitespace-nowrap">Volver</button>
            <button onClick={() => window.print()} className="bg-red-600 hover:bg-red-700 min-h-[40px] px-4 sm:px-6 py-2 rounded-lg font-black text-white shadow-[0_3px_0_#991b1b] active:translate-y-px active:shadow-none transition-all flex items-center gap-1.5 text-sm uppercase cursor-pointer border-none whitespace-nowrap"><span className="material-symbols-outlined text-[18px]">print</span> Imprimir</button>
          </div>
        </div>

        <div className="py-4 sm:py-8 px-3 sm:px-4 print:pt-2 print:pb-0 print:px-2 print-container">
          {/* Header Imprimible */}
          <div className="bg-white border-2 border-black p-3 sm:p-6 mb-4 sm:mb-6 print:p-2 print:mb-1 rounded-md shadow-sm flex items-center justify-between gap-2.5">
            <div className="w-14 h-12 sm:w-[130px] sm:h-[100px] print:w-[110px] print:h-[70px] flex items-center justify-center shrink-0">
              {logo1UrlFinal && <img src={logo1UrlFinal} alt="Logo 1" className="max-h-full max-w-full object-contain" />}
            </div>
            <div className="text-center min-w-0 flex-1">
              <h1 className="text-base sm:text-2xl print:text-xl font-black text-black uppercase mb-1 leading-tight">{formData.nombre_evento} {formData.numero_evento ? `#${formData.numero_evento}` : ''}</h1>
              <p className="text-xs sm:text-sm print:text-xs font-bold text-gray-600 uppercase tracking-wide sm:tracking-widest">{formatFriendlyDate(formData.fecha)} | {formData.ciudad} | {formData.disciplina}</p>
              <div className="mt-2 print:mt-1 text-xs print:text-[10px] font-black text-red-600 border border-red-600 inline-block px-3 sm:px-4 py-1 print:py-0.5 rounded-sm uppercase">Control de Resultados</div>
            </div>
            <div className="w-14 h-12 sm:w-[130px] sm:h-[100px] print:w-[110px] print:h-[70px] flex items-center justify-center shrink-0">
              {logo2UrlFinal && <img src={logo2UrlFinal} alt="Logo 2" className="max-h-full max-w-full object-contain" />}
            </div>
          </div>

          {/* Grid de Tarjetas de Peleas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2 print:gap-2">
            {flattenPeleas.map((pelea, idx) => (
              <div key={`control-card-${idx}`} className="bg-white border-2 border-black rounded-sm flex flex-col relative sm:min-h-[300px] print:min-h-0 print:h-[230px] print:break-inside-avoid overflow-hidden">
                {/* Background Watermark for Control Sheet too */}
                {watermarkUrlFinal && (
                  <div className="absolute inset-0 flex items-center justify-center opacity-[0.05] pointer-events-none z-0 grayscale">
                    <img src={watermarkUrlFinal} alt="W" className="max-w-[60%] max-h-[60%] object-contain" />
                  </div>
                )}

                {/* Top Section: Category and Number */}
                <div className="bg-black text-white px-3 py-2 flex justify-between items-center z-10">
                  <span className="font-bold text-sm sm:text-[13px] print:text-[13px] uppercase tracking-wider">{pelea.tipo_pelea}</span>
                  <span className="bg-red-600 px-2.5 py-0.5 text-xs print:text-[11px] font-black italic">PELEA #{idx + 1}</span>
                </div>

                <div className="p-3.5 sm:p-4 print:p-2 flex flex-col flex-1 z-10">
                  {/* Fighters Section */}
                  <div className="flex items-stretch gap-2 mb-3.5 sm:mb-4 print:mb-2">
                    <div className="flex-1 bg-red-50 border border-red-200 p-2 print:p-1.5 rounded text-center relative flex flex-col justify-center">
                      <span className="inline-block sm:absolute sm:-top-2 sm:left-2 mx-auto mb-1 sm:mb-0 bg-red-600 text-white text-[10px] print:text-[7px] font-bold px-1.5 py-0.5 print:py-0 rounded uppercase">Rojo</span>
                      <div className="font-black text-sm sm:text-[13px] print:text-[13px] text-red-700 uppercase mt-0.5 truncate">{pelea.rojo_apellido}</div>
                      {pelea.rojo_apodo && <div className="text-xs print:text-[8px] text-gray-600 italic truncate">"{pelea.rojo_apodo}"</div>}
                    </div>
                    <div className="flex items-center text-xs print:text-[10px] font-black text-gray-500 italic shrink-0">VS</div>
                    <div className="flex-1 bg-blue-50 border border-blue-200 p-2 print:p-1.5 rounded text-center relative flex flex-col justify-center">
                      <span className="inline-block sm:absolute sm:-top-2 sm:right-2 mx-auto mb-1 sm:mb-0 bg-blue-600 text-white text-[10px] print:text-[7px] font-bold px-1.5 py-0.5 print:py-0 rounded uppercase">Azul</span>
                      <div className="font-black text-sm sm:text-[13px] print:text-[13px] text-blue-700 uppercase mt-0.5 truncate">{pelea.azul_apellido}</div>
                      {pelea.azul_apodo && <div className="text-xs print:text-[8px] text-gray-600 italic truncate">"{pelea.azul_apodo}"</div>}
                    </div>
                  </div>

                  {/* Annotation Area */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2.5 sm:gap-2 print:gap-1.5 flex-1">
                    {/* Ganador */}
                    <div className="border border-dashed border-gray-400 p-2.5 sm:p-2 print:p-1 rounded flex flex-col justify-center">
                      <div className="text-xs sm:text-[10px] print:text-[8px] font-black uppercase text-gray-600 mb-2 sm:mb-0.5">Ganador:</div>
                      <div className="flex justify-around items-center">
                        <div className="flex flex-col items-center gap-1 print:gap-0.5">
                          <div className="w-8 h-8 sm:w-6 sm:h-6 print:w-4 print:h-4 border-2 border-red-600 rounded-full"></div>
                          <span className="text-xs sm:text-[9px] print:text-[7px] font-bold uppercase text-red-600">Rojo</span>
                        </div>
                        <div className="flex flex-col items-center gap-1 print:gap-0.5">
                          <div className="w-8 h-8 sm:w-6 sm:h-6 print:w-4 print:h-4 border-2 border-blue-600 rounded-full"></div>
                          <span className="text-xs sm:text-[9px] print:text-[7px] font-bold uppercase text-blue-600">Azul</span>
                        </div>
                      </div>
                    </div>
                    {/* Método y Round */}
                    <div className="flex flex-col gap-2 sm:gap-1.5 print:gap-1">
                      <div className="border border-dashed border-gray-400 p-2.5 sm:p-1.5 print:p-1 rounded grid grid-cols-2 gap-x-3 gap-y-2 sm:gap-x-2 sm:gap-y-1">
                        {['K.O', 'T.K.O', 'Decisión Unánime', 'Decisión Dividida'].map(m => (
                          <div key={m} className="flex items-center gap-2 print:gap-1.5">
                            <div className="w-4 h-4 sm:w-3.5 sm:h-3.5 print:w-3.5 print:h-3.5 border border-gray-600 shrink-0"></div>
                            <span className="text-xs sm:text-[9px] print:text-[7.5px] font-bold uppercase leading-tight">{m}</span>
                          </div>
                        ))}
                      </div>
                      <div className="border border-dashed border-gray-400 p-2.5 sm:p-1.5 print:p-1 rounded flex flex-col justify-center">
                        <div className="text-xs sm:text-[10px] print:text-[8.5px] font-black text-gray-600 print:text-gray-400 flex flex-col gap-2 print:gap-1 uppercase">
                          <div className="flex justify-between items-end gap-2">Round: <div className="border-b border-gray-500 flex-1 max-w-[90px] pb-px"></div></div>
                          <div className="flex justify-between items-end gap-2">Tiempo: <div className="border-b border-gray-500 flex-1 max-w-[110px] pb-px"></div></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-black p-1.5 print:p-1 text-center bg-gray-50 mt-auto">
                  <span className="text-[11px] sm:text-[9px] print:text-[7px] font-black text-gray-500 print:text-gray-400 uppercase tracking-[0.15em] print:tracking-[0.2em]">Firma de Oficial / Supervisor</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (isResultMode) {
    const logo1UrlFinal = logoMode === 'cramm' ? '/logo_cramm.png' : (logoMode === 'url' ? logoUrlInput : (logoFile ? URL.createObjectURL(logoFile) : null));
    const logo2UrlFinal = logo2Mode === 'cramm' ? '/logo_cramm.png' : (logo2Mode === 'url' ? logo2UrlInput : (logo2File ? URL.createObjectURL(logo2File) : null));
    const watermarkUrlFinal = watermarkMode === 'cramm' ? '/logo_cramm.png' : (watermarkMode === 'url' ? watermarkUrlInput : (watermarkFile ? URL.createObjectURL(watermarkFile) : null));
    const flattenPeleas = [];
    fightFormsData.forEach((grupoCategoria) => {
      grupoCategoria.forEach((pelea) => {
        flattenPeleas.push(pelea);
      });
    });

    const totalPaginas = Math.ceil(flattenPeleas.length / 2) || 1;
    const hojasHTML = [];
    const { scale: resultSheetScale, canToggleZoom: canToggleResultZoom } = getSheetMetrics(viewportSize.w < 640 ? 135 : 85);
    const isMobileCardView = viewportSize.w < 640 && mobilePreviewMode === 'cards';

    for (let i = 0; i < totalPaginas; i++) {
      const peleasPagina = flattenPeleas.slice(i * 2, (i + 1) * 2);
      // Rellenar con nulls si solo hay 1 pelea en la página
      while (peleasPagina.length < 2) peleasPagina.push(null);

      hojasHTML.push(
        <div key={`pagina-res-${i}`} className="sheet-scale-outer" style={{ '--sheet-scale': resultSheetScale }}>
          <div className="sheet-scale-inner">
            <div className="hoja-resultado-carta">
          {peleasPagina.map((pelea, idx) => (
            <div key={`result-card-${i}-${idx}`} style={{ flex: '1 1 0', minHeight: 0, border: '4px solid black', padding: '20px', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', background: 'white', position: 'relative' }}>
              {pelea ? (
                <>
                  {/* WATERMARK BACKGROUND */}
                  {watermarkUrlFinal && (
                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.18, pointerEvents: 'none', zIndex: 0 }}>
                      <img src={watermarkUrlFinal} alt="Watermark" style={{ maxWidth: '75%', maxHeight: '75%', objectFit: 'contain', filter: 'grayscale(100%)' }} />
                    </div>
                  )}
                  {/* TÍTULO Y LOGOS */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px', gap: '20px', position: 'relative' }}>
                    {/* Logo Izquierdo */}
                    <div style={{ width: '100px', height: '75px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                      {logo1UrlFinal && <img src={logo1UrlFinal} alt="Logo 1" style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />}
                    </div>

                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', fontWeight: '900', textTransform: 'uppercase', textDecoration: 'underline', letterSpacing: '0.2em', lineHeight: '1.2' }}>TARJETA DE RESULTADO</div>
                      <div style={{ fontSize: '16px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.3em', marginTop: '4px' }}>"VENCEDOR"</div>
                    </div>

                    {/* Logo Derecho */}
                    <div style={{ width: '100px', height: '75px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                      {logo2UrlFinal && <img src={logo2UrlFinal} alt="Logo 2" style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />}
                    </div>
                  </div>

                  {/* TIEMPO Y ROUND */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px', padding: '0 20px', alignItems: 'flex-end' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                      <span style={{ fontWeight: '900', fontSize: '13px', whiteSpace: 'nowrap' }}>TIEMPO:</span>
                      <div style={{ display: 'flex', gap: '8px', borderBottom: '2px solid black', paddingBottom: '2px', minWidth: '140px', justifyContent: 'center', fontSize: '10px', color: '#888' }}>
                        <span>min</span>
                        <span style={{ color: 'black' }}>/</span>
                        <span>seg</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                      <span style={{ fontWeight: '900', fontSize: '13px', whiteSpace: 'nowrap' }}>ROUND:</span>
                      <div style={{ borderBottom: '2px solid black', width: '100px', height: '20px' }}></div>
                    </div>
                  </div>

                  {/* COLUMNAS PRINCIPALES */}
                  <div style={{ display: 'flex', flex: '1', position: 'relative', borderTop: '2px solid black', paddingTop: '16px' }}>
                    {/* LÍNEA DIVISORIA CENTRAL */}
                    <div style={{ position: 'absolute', left: '50%', top: '0', bottom: '0', width: '3px', background: 'black', transform: 'translateX(-50%)' }}></div>

                    {/* COLUMNA IZQUIERDA - ESQUINA ROJA */}
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingRight: '30px', gap: '10px' }}>
                      <div style={{ fontWeight: '900', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.1em', textAlign: 'center' }}>K.O.</div>
                      <div style={{ fontWeight: '900', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.1em', textAlign: 'center' }}>Decisión Unánime</div>

                      <div style={{ width: '100%', border: '3px solid #e74c3c', padding: '12px', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', marginTop: '10px' }}>
                        <span style={{ color: '#e74c3c', fontWeight: '900', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.15em', display: 'block', marginBottom: '8px', borderBottom: '1px solid #fca5a5', paddingBottom: '4px', width: '100%' }}>Esquina Roja</span>
                        <div style={{ fontWeight: '900', fontSize: '15px', textTransform: 'uppercase', lineHeight: '1.4', color: 'black' }}>
                          {pelea.rojo_nombre}{' '}
                          {pelea.rojo_apodo ? <em>"{pelea.rojo_apodo}"</em> : null}{' '}
                          {pelea.rojo_apellido}
                        </div>
                      </div>
                    </div>

                    {/* COLUMNA DERECHA - ESQUINA AZUL */}
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingLeft: '30px', gap: '10px' }}>
                      <div style={{ fontWeight: '900', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.1em', textAlign: 'center' }}>K.O. Técnico (T.K.O)</div>
                      <div style={{ fontWeight: '900', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.1em', textAlign: 'center' }}>Decisión Dividida</div>

                      <div style={{ width: '100%', border: '3px solid #3498db', padding: '12px', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', marginTop: '10px' }}>
                        <span style={{ color: '#3498db', fontWeight: '900', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.15em', display: 'block', marginBottom: '8px', borderBottom: '1px solid #93c5fd', paddingBottom: '4px', width: '100%' }}>Esquina Azul</span>
                        <div style={{ fontWeight: '900', fontSize: '15px', textTransform: 'uppercase', lineHeight: '1.4', color: 'black' }}>
                          {pelea.azul_nombre}{' '}
                          {pelea.azul_apodo ? <em>"{pelea.azul_apodo}"</em> : null}{' '}
                          {pelea.azul_apellido}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ flex: '1' }}></div>
              )}
            </div>
          ))}
            </div>
          </div>
        </div>
      );
    }

    const mobileResultCardsHTML = flattenPeleas.map((pelea, idx) => (
      <div key={`mobile-res-${idx}`} className="bg-white border-[3px] border-black p-4 rounded-sm shadow-xl relative overflow-hidden">
        {watermarkUrlFinal && (
          <div className="absolute inset-0 flex items-center justify-center opacity-[0.12] pointer-events-none z-0">
            <img src={watermarkUrlFinal} alt="Watermark" className="max-w-[70%] max-h-[70%] object-contain grayscale" />
          </div>
        )}
        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="w-11 h-9 flex items-center justify-center shrink-0">
              {logo1UrlFinal && <img src={logo1UrlFinal} alt="Logo 1" className="max-h-full max-w-full object-contain" />}
            </div>
            <div className="text-center flex-1 min-w-0">
              <div className="text-[13px] font-black uppercase underline tracking-wide text-black leading-tight">Tarjeta de Resultado</div>
              <div className="text-xs font-black uppercase tracking-[0.18em] text-black mt-0.5">"Vencedor"</div>
              <div className="inline-block mt-1 px-2 py-0.5 bg-gray-100 border border-gray-300 rounded text-[11px] font-bold uppercase text-gray-700">Pelea #{idx + 1}</div>
            </div>
            <div className="w-11 h-9 flex items-center justify-center shrink-0">
              {logo2UrlFinal && <img src={logo2UrlFinal} alt="Logo 2" className="max-h-full max-w-full object-contain" />}
            </div>
          </div>

          <div className="flex justify-between items-end gap-3 mb-4 border-b-2 border-black pb-3 text-xs font-black text-black">
            <div className="flex items-end gap-1.5 flex-1">
              <span>TIEMPO:</span>
              <div className="flex-1 border-b-2 border-black text-center text-[11px] font-semibold text-gray-500 pb-0.5">min / seg</div>
            </div>
            <div className="flex items-end gap-1.5 w-28">
              <span>ROUND:</span>
              <div className="flex-1 border-b-2 border-black h-5"></div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div className="border-[3px] border-[#e74c3c] bg-white/90 p-3 text-center rounded-sm">
              <div className="text-xs font-black text-[#e74c3c] uppercase tracking-widest border-b border-red-200 pb-1 mb-2">Esquina Roja</div>
              <div className="text-base font-black uppercase text-black leading-snug mb-2">
                {pelea.rojo_nombre} {pelea.rojo_apodo ? <em>"{pelea.rojo_apodo}"</em> : null} {pelea.rojo_apellido}
              </div>
              <div className="text-xs font-bold uppercase text-gray-700 tracking-wide">K.O. · Decisión Unánime</div>
            </div>

            <div className="border-[3px] border-[#3498db] bg-white/90 p-3 text-center rounded-sm">
              <div className="text-xs font-black text-[#3498db] uppercase tracking-widest border-b border-blue-200 pb-1 mb-2">Esquina Azul</div>
              <div className="text-base font-black uppercase text-black leading-snug mb-2">
                {pelea.azul_nombre} {pelea.azul_apodo ? <em>"{pelea.azul_apodo}"</em> : null} {pelea.azul_apellido}
              </div>
              <div className="text-xs font-bold uppercase text-gray-700 tracking-wide">K.O. Técnico (T.K.O) · Decisión Dividida</div>
            </div>
          </div>
        </div>
      </div>
    ));

    return (
      <div className="resultado-wrapper bg-[#1a1a1a] min-h-screen print:bg-white print:min-h-0 print:p-0">
        <div className="no-print sticky top-0 bg-[#222] text-white p-3 sm:p-4 flex flex-col sm:flex-row justify-between items-center z-50 border-b border-black shadow-[0_4px_12px_rgba(0,0,0,0.4)] gap-2.5">
          <div className="flex items-center justify-between w-full sm:w-auto gap-2 min-w-0">
            <h2 className="m-0 text-base sm:text-[18px] font-black tracking-wide sm:tracking-widest text-[#ef4444] uppercase whitespace-nowrap">
              <span className="sm:hidden">Resultados</span>
              <span className="hidden sm:inline">Tarjetas de Resultado</span>
            </h2>
            <div className="flex sm:hidden gap-2 shrink-0">
              <button onClick={() => setIsResultMode(false)} className="bg-[#444] border-none text-white min-h-[40px] px-3.5 py-2 rounded-lg font-bold cursor-pointer uppercase text-xs whitespace-nowrap">
                Volver
              </button>
              <button onClick={() => window.print()} className="bg-[#dc2626] border-none text-white min-h-[40px] px-3.5 py-2 rounded-lg font-black cursor-pointer uppercase text-xs flex items-center gap-1 whitespace-nowrap">
                <span className="material-symbols-outlined text-[18px]">print</span> Imprimir
              </button>
            </div>
          </div>

          {viewportSize.w < 640 && (
            <div className="w-full flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 bg-[#111] p-1 rounded-lg flex-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setMobilePreviewMode('cards')}
                  className={`min-h-[36px] px-2 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${mobilePreviewMode === 'cards' ? 'bg-[#dc2626] text-white shadow-sm' : 'text-gray-300'}`}
                >
                  Vista Tarjetas
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePreviewMode('sheet')}
                  className={`min-h-[36px] px-2 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${mobilePreviewMode === 'sheet' ? 'bg-[#dc2626] text-white shadow-sm' : 'text-gray-300'}`}
                >
                  Hoja Carta ({totalPaginas})
                </button>
              </div>
              {mobilePreviewMode === 'sheet' && canToggleResultZoom && (
                <button
                  type="button"
                  onClick={() => setSheetZoomMode(prev => prev === 'fit' ? 'width' : 'fit')}
                  className="bg-[#333] hover:bg-[#444] border border-white/15 text-gray-100 min-h-[44px] px-3 rounded-lg font-bold cursor-pointer text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-base">{sheetZoomMode === 'fit' ? 'zoom_in' : 'fit_screen'}</span>
                  {sheetZoomMode === 'fit' ? '100%' : 'Ajustar'}
                </button>
              )}
            </div>
          )}

          <div className="hidden sm:flex flex-wrap gap-3 justify-center">
            {canToggleResultZoom && (
              <button
                type="button"
                onClick={() => setSheetZoomMode(prev => prev === 'fit' ? 'width' : 'fit')}
                className="bg-[#333] hover:bg-[#444] border border-white/15 text-gray-100 px-3 py-2 rounded-md font-semibold cursor-pointer text-[12px] flex items-center gap-1 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-sm">{sheetZoomMode === 'fit' ? 'zoom_in' : 'fit_screen'}</span>
                {sheetZoomMode === 'fit' ? 'Tamaño real' : 'Ajustar hoja'}
              </button>
            )}
            <button onClick={() => setIsResultMode(false)} className="bg-[#444] border-none text-white px-5 py-2 rounded-md font-bold cursor-pointer uppercase tracking-wider text-[13px] whitespace-nowrap">
              ← Regresar
            </button>
            <button onClick={() => window.print()} className="bg-[#dc2626] border-none text-white px-8 py-2 rounded-md font-black cursor-pointer uppercase tracking-wider text-[13px] shadow-[0_4px_0_#991b1b] flex items-center justify-center gap-2 whitespace-nowrap">
              <span className="material-symbols-outlined text-[18px]">print</span> Imprimir Ahora
            </button>
          </div>
        </div>

        {isMobileCardView && (
          <div className="no-print py-5 px-4 space-y-4">
            {mobileResultCardsHTML}
          </div>
        )}

        <div className={`${isMobileCardView ? 'hidden ' : ''}print-sheets-container resultado-content py-5 sm:py-8 px-2 sm:px-6 overflow-x-auto print:overflow-visible print:p-0 print:m-0`}>
          {hojasHTML}
        </div>
      </div>
    )
  }

  if (isHistoryMode) {
    return (
      <div className="historial-wrapper bg-gray-100 min-h-screen font-sans no-print">
        {/* Header Fijo */}
        <div className="sticky top-0 bg-[#1a1a1a] text-white flex justify-between items-center gap-2 p-3.5 sm:p-4 z-50 shadow-lg border-b border-red-600 px-4 sm:px-8">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="material-symbols-outlined text-red-500 text-2xl sm:text-3xl shrink-0">history</span>
            <div className="min-w-0">
              <h2 className="m-0 font-black text-base sm:text-xl tracking-wide sm:tracking-widest text-white uppercase truncate">Historial de Eventos</h2>
              <p className="m-0 text-xs text-gray-400 font-medium hidden sm:block">Eventos guardados en la base de datos Supabase</p>
            </div>
          </div>
          <button onClick={() => setIsHistoryMode(false)} className="bg-gray-700 hover:bg-gray-600 min-h-[40px] px-4 py-2 rounded-lg text-sm font-bold text-white transition-colors cursor-pointer border-none flex items-center gap-1 shrink-0">
            Volver
          </button>
        </div>

        {/* Contenido Principal */}
        <div className="py-4 sm:py-8 px-3.5 sm:px-8 max-w-[1000px] mx-auto">
          <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200 mb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3.5">
            <div>
              <h3 className="m-0 text-base sm:text-lg font-bold text-[#111] uppercase">Eventos Almacenados ({historyEvents.length})</h3>
              <p className="m-0 text-sm sm:text-xs text-gray-500 mt-1">Selecciona un evento para reimprimir sus tarjetas, editar su información o eliminarlo.</p>
            </div>
            <button onClick={fetchHistorialEventos} className="w-full sm:w-auto min-h-[44px] justify-center bg-gray-100 hover:bg-gray-200 text-[#333] border border-gray-300 px-4 py-2 rounded-lg text-sm sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0">
              <span className="material-symbols-outlined text-base sm:text-sm">refresh</span> Actualizar Lista
            </button>
          </div>

          {isLoadingHistory ? (
            <div className="bg-white p-10 rounded-xl text-center shadow-sm border border-gray-200">
              <div className="text-gray-500 font-bold text-base sm:text-sm">Cargando historial desde la base de datos...</div>
            </div>
          ) : historyEvents.length === 0 ? (
            <div className="bg-white p-10 rounded-xl text-center shadow-sm border border-gray-200">
              <span className="material-symbols-outlined text-5xl text-gray-300 mb-2">folder_off</span>
              <div className="text-gray-700 font-bold text-base mb-1">No hay eventos guardados aún</div>
              <p className="text-sm text-gray-400 max-w-xs mx-auto mb-5">Crea un evento nuevo y finaliza el registro para que aparezca en tu historial.</p>
              <button onClick={() => setIsHistoryMode(false)} className="min-h-[46px] bg-[#b91d22] text-white px-6 py-2.5 rounded-lg text-sm font-bold uppercase cursor-pointer border-none shadow-sm">
                Crear Primer Evento
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {historyEvents.map((ev) => {
                const totalPeleas = ev.peleas ? ev.peleas.length : 0;
                return (
                  <div key={`hist-ev-${ev.id}`} className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <span className="font-black text-base sm:text-lg text-[#111] uppercase tracking-wide break-words">{ev.nombre_evento} {ev.numero_evento ? `#${ev.numero_evento}` : ''}</span>
                        {ev.disciplina && <span className="bg-red-100 text-[#b91d22] text-xs font-black px-2.5 py-0.5 rounded uppercase border border-red-200">{ev.disciplina}</span>}
                        <span className="bg-gray-100 text-gray-700 text-xs font-extrabold px-2.5 py-0.5 rounded uppercase border border-gray-200">{totalPeleas} {totalPeleas === 1 ? 'combate' : 'combates'}</span>
                      </div>
                      <div className="text-sm sm:text-xs text-gray-600 flex items-center gap-x-4 gap-y-1 flex-wrap font-medium">
                        <span>📅 {formatFriendlyDate(ev.fecha)}</span>
                        <span>📍 {ev.ciudad || 'Sin Sede'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end pt-3 sm:pt-0 border-t sm:border-t-0 border-gray-100">
                      <button onClick={() => cargarEventoDesdeHistorial(ev, 'ver')} className="flex-1 sm:flex-none justify-center min-h-[44px] bg-[#3a475a] hover:bg-[#2a3442] text-white px-4 py-2.5 rounded-lg text-sm sm:text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer border-none transition-colors shadow-sm">
                        <span className="material-symbols-outlined text-base sm:text-sm">print</span> Ver / Imprimir
                      </button>
                      <button onClick={() => cargarEventoDesdeHistorial(ev, 'editar')} className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm sm:text-xs font-bold uppercase flex items-center gap-1.5 cursor-pointer border-none transition-colors shadow-sm">
                        <span className="material-symbols-outlined text-base sm:text-sm">edit</span> Editar
                      </button>
                      <button onClick={() => eliminarEventoHistorial(ev.id, ev.nombre_evento)} className="min-h-[44px] min-w-[44px] justify-center bg-white hover:bg-red-50 text-red-600 border border-red-200 px-3 py-2.5 rounded-lg text-sm font-bold flex items-center cursor-pointer transition-colors shadow-sm" title="Eliminar Evento">
                        <span className="material-symbols-outlined text-lg sm:text-base">delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {renderConfirmModal()}
      </div>
    );
  }

  // --- RENDER PRINCIPAL APP ---
  return (
    <div className="flex justify-center items-start min-h-screen pt-0 sm:pt-8 pb-0 sm:pb-10 sm:px-4 bg-[#eef1f5] no-print">
      <div className={`w-full min-h-screen sm:min-h-0 bg-white rounded-none sm:rounded-xl sm:shadow-[0_10px_35px_rgb(0,0,0,0.12)] overflow-hidden font-sans transition-all duration-300 ${currentStep === 1 ? 'max-w-[720px]' : 'max-w-[880px]'}`}>

        <div className={currentStep === 1 || isSuccess ? "bg-[#b91d22] text-white py-4 sm:py-6 px-4 sm:px-6 relative" : "bg-[#52627a] text-white py-4 sm:py-5 px-4 sm:px-6 relative"}>
          <div className="flex items-center justify-between sm:justify-center gap-3">
            <div className="text-left sm:text-center min-w-0">
              <h1 className="m-0 text-xl sm:text-[26px] font-extrabold tracking-wide leading-tight">Generador de Tarjetas</h1>
              <p className="mt-1 sm:mt-1.5 text-sm opacity-95 font-medium tracking-wide">
                {extractTopBarHelpText()}
              </p>
            </div>
            {(currentStep === 1 && !isSuccess) && (
              <button type="button" onClick={() => { fetchHistorialEventos(); setIsHistoryMode(true); }} className="sm:absolute sm:right-5 sm:top-1/2 sm:-translate-y-1/2 bg-black/30 hover:bg-black/45 text-white border border-white/30 min-h-[40px] px-3.5 py-2 rounded-full text-xs sm:text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm shrink-0">
                <span className="material-symbols-outlined text-base">history</span> <span>HISTORIAL</span>
              </button>
            )}
          </div>
        </div>

        {status.message && (
          <div className={`p-3.5 text-center text-sm font-bold text-white shadow-inner ${status.type === 'success' ? 'bg-green-600' :
            status.type === 'error' ? 'bg-red-600' : 'bg-blue-600'
            }`}>
            {status.message}
          </div>
        )}
        {/* PANTALLA EXCLUSIVA DE ÉXITO PERMANENTE */}
        {isSuccess && (
          <div className="p-5 sm:p-10 text-center py-8 sm:py-14 bg-white flex flex-col items-center">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#f0f9f3] text-green-600 rounded-full flex items-center justify-center mb-4 sm:mb-6 text-3xl font-black border border-green-200">✓</div>
            <h2 className="text-xl sm:text-2xl font-black text-[#111] mb-1.5 uppercase">¡Registro Terminado!</h2>
            <p className="text-gray-600 text-sm sm:text-base mb-6 sm:mb-8 max-w-sm">Genera o previsualiza los formatos listos para imprimir de tu evento.</p>

            <div className="flex flex-col gap-3 items-center w-full max-w-[380px]">
              <button type="button" onClick={() => setIsPrintMode(true)} className="w-full min-h-[52px] bg-[#3a475a] hover:bg-[#2a3442] border-none text-white py-3.5 px-4 font-bold rounded-lg uppercase tracking-wide text-sm transition-colors shadow-sm cursor-pointer">
                <div className="flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[20px]">print</span> Tarjetas de Jueces</div>
              </button>
              <button type="button" onClick={() => setIsResultMode(true)} className="w-full min-h-[52px] bg-[#b91d22] hover:bg-[#96181b] border-none text-white py-3.5 px-4 font-bold rounded-lg uppercase tracking-wide text-sm transition-colors shadow-[0_4px_0_rgb(130,20,24)] active:translate-y-1 active:shadow-none cursor-pointer">
                <div className="flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[20px]">emoji_events</span> Tarjetas de Resultados</div>
              </button>
              <button type="button" onClick={() => setIsControlMode(true)} className="w-full min-h-[52px] bg-[#1a1a1a] hover:bg-black border-none text-white py-3.5 px-4 font-bold rounded-lg uppercase tracking-wide text-sm transition-colors shadow-[0_4px_0_#444] active:translate-y-1 active:shadow-none cursor-pointer">
                <div className="flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[20px]">fact_check</span> Control de Resultados</div>
              </button>
              <button type="button" onClick={() => setIsChecklistMode(true)} className="w-full min-h-[52px] bg-[#2d6a4f] hover:bg-[#1b4332] border-none text-white py-3.5 px-4 font-bold rounded-lg uppercase tracking-wide text-sm transition-colors shadow-[0_4px_0_#1b4332] active:translate-y-1 active:shadow-none cursor-pointer">
                <div className="flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[20px]">checklist</span> Lista de Chequeo</div>
              </button>

              <div className="w-full border-t border-gray-200 my-2"></div>

              <button type="button" onClick={() => { fetchHistorialEventos(); setIsHistoryMode(true); }} className="w-full min-h-[48px] bg-[#4a5568] hover:bg-[#323c4d] border-none text-white py-3 px-4 font-bold rounded-lg uppercase tracking-wide text-sm transition-colors shadow-sm cursor-pointer">
                <div className="flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[19px]">history</span> Ver Historial de Eventos</div>
              </button>
              <button type="button" onClick={resetFormulario} className="w-full min-h-[48px] bg-white border border-[#ccc] hover:bg-gray-50 text-[#222] py-3 px-4 font-bold rounded-lg uppercase tracking-wide text-sm transition-colors cursor-pointer">
                <div className="flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[19px]">add</span> Crear Evento Nuevo</div>
              </button>
            </div>
          </div>
        )}
        {/* STEP 1: FORMULARIO DEL EVENTO Y SU GENERADOR DE CATEGORIAS */}
        {!isSuccess && currentStep === 1 && (
          <form className="p-4 sm:p-8 sm:px-10" onSubmit={proceedFromStep1} autoComplete="off" noValidate>

            {/* COMPACTAMOS EVENTO Y CIUDAD ARRIBA */}
            <div className="mb-5 sm:mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">

              <div>
                <label className="block text-sm font-bold text-[#111] mb-2 uppercase tracking-wide">Nombre del Evento *</label>
                {isAddingNombre ? (
                  <div className="flex items-center gap-1.5">
                    <input type="text" value={nuevoNombreInput} onChange={(e) => setNuevoNombreInput(e.target.value)} placeholder="Ej. Budo Strike..." className="flex-grow min-w-0 min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#b91d22]/25" autoFocus autoComplete="off" />
                    <button type="button" onClick={handleSaveNuevoNombre} className="bg-green-600 hover:bg-green-700 text-white w-[48px] h-[48px] shrink-0 rounded-lg flex justify-center items-center transition-colors"><span className="material-symbols-outlined text-[22px]">check</span></button>
                    <button type="button" onClick={() => { setIsAddingNombre(false); setNuevoNombreInput(''); }} className="bg-gray-500 hover:bg-gray-600 text-white w-[48px] h-[48px] shrink-0 rounded-lg flex justify-center items-center transition-colors"><span className="material-symbols-outlined text-[22px]">close</span></button>
                  </div>
                ) : isDeletingNombre ? (
                  <div className="flex flex-col bg-white border border-red-400 rounded-lg max-h-44 relative overflow-hidden">
                    <div className="bg-red-50 p-2.5 border-b border-red-200 flex justify-between items-center text-xs text-red-700 font-bold"><span>Hacer clic para borrar:</span> <button type="button" onClick={() => setIsDeletingNombre(false)} className="flex items-center p-1"><span className="material-symbols-outlined text-[18px]">close</span></button> </div>
                    <div className="overflow-y-auto w-full">
                      {nombresEventos.map((n) => (<button key={n.id} type="button" onClick={() => executeDeleteNombre(n.nombre)} className="w-full text-left p-3 hover:bg-red-100 border-b border-gray-100 last:border-0 cursor-pointer text-sm flex items-center justify-between"><span className="flex-1">{n.nombre}</span><span className="material-symbols-outlined text-[18px] text-red-500">close</span></button>))}
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-1.5 min-h-[48px] relative">
                    <select id="input-nombre_evento" name="nombre_evento" value={formData.nombre_evento} onChange={handleChange1} className={`flex-1 min-w-0 h-[48px] px-3 py-2 text-base sm:text-sm border rounded-lg bg-white text-[#222] cursor-pointer ${formErrors.includes('nombre_evento') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#d6dee8]'}`} required>
                      <option value="" disabled hidden>Seleccione evento</option>
                      {nombresEventos.map((n) => (<option key={n.id} value={n.nombre}>{n.nombre}</option>))}
                    </select>
                    {tooltipField === 'nombre_evento' && <ValidationTooltip message="Completa este campo" />}
                    <button type="button" onClick={() => { setIsAddingNombre(true); setIsDeletingNombre(false); }} className="w-[46px] h-[48px] shrink-0 bg-white border border-[#d6dee8] rounded-lg text-[#333] flex justify-center items-center text-xl font-semibold hover:bg-gray-50" title="Agregar evento">+</button>
                    <button type="button" onClick={() => setIsDeletingNombre(true)} className="w-[46px] h-[48px] shrink-0 bg-white border border-[#d6dee8] rounded-lg text-red-500 flex justify-center items-center hover:bg-red-50" title="Eliminar evento"><span className="material-symbols-outlined text-[20px]">delete</span></button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold text-[#111] mb-2 uppercase tracking-wide">Sede *</label>
                {isAddingCiudad ? (
                  <div className="flex items-center gap-1.5">
                    <input type="text" value={nuevaCiudadInput} onChange={(e) => setNuevaCiudadInput(e.target.value)} placeholder="Agregar Sede" className="flex-grow min-w-0 min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#b91d22]/25" autoFocus autoComplete="off" />
                    <button type="button" onClick={handleSaveNuevaCiudad} className="bg-green-600 hover:bg-green-700 text-white w-[48px] h-[48px] shrink-0 rounded-lg flex justify-center items-center transition-colors"><span className="material-symbols-outlined text-[22px]">check</span></button>
                    <button type="button" onClick={() => { setIsAddingCiudad(false); setNuevaCiudadInput(''); }} className="bg-gray-500 hover:bg-gray-600 text-white w-[48px] h-[48px] shrink-0 rounded-lg flex justify-center items-center transition-colors"><span className="material-symbols-outlined text-[22px]">close</span></button>
                  </div>
                ) : isDeletingCiudad ? (
                  <div className="flex flex-col bg-white border border-red-400 rounded-lg max-h-44 relative overflow-hidden">
                    <div className="bg-red-50 p-2.5 border-b border-red-200 flex justify-between items-center text-xs text-red-700 font-bold"><span>Hacer clic para borrar:</span> <button type="button" onClick={() => setIsDeletingCiudad(false)} className="flex items-center p-1"><span className="material-symbols-outlined text-[18px]">close</span></button> </div>
                    <div className="overflow-y-auto w-full">
                      {ciudades.map((c) => (<button key={c.id} type="button" onClick={() => executeDeleteCiudad(c.nombre)} className="w-full text-left p-3 hover:bg-red-100 border-b border-gray-100 last:border-0 cursor-pointer text-sm flex items-center justify-between"><span className="flex-1">{c.nombre}</span><span className="material-symbols-outlined text-[18px] text-red-500">close</span></button>))}
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-1.5 min-h-[48px] relative">
                    <select id="input-ciudad" name="ciudad" value={formData.ciudad} onChange={handleChange1} className={`flex-1 min-w-0 h-[48px] px-3 py-2 text-base sm:text-sm border rounded-lg bg-white text-[#222] cursor-pointer ${formErrors.includes('ciudad') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#d6dee8]'}`} required>
                      <option value="" disabled hidden>Seleccione sede</option>
                      {ciudades.map((c) => (<option key={c.id} value={c.nombre}>{c.nombre}</option>))}
                    </select>
                    {tooltipField === 'ciudad' && <ValidationTooltip message="Completa este campo" />}
                    <button type="button" onClick={() => { setIsAddingCiudad(true); setIsDeletingCiudad(false); }} className="w-[46px] h-[48px] shrink-0 bg-white border border-[#d6dee8] rounded-lg text-[#333] flex justify-center items-center text-xl font-semibold hover:bg-gray-50" title="Agregar sede">+</button>
                    <button type="button" onClick={() => setIsDeletingCiudad(true)} className="w-[46px] h-[48px] shrink-0 bg-white border border-[#d6dee8] rounded-lg text-red-500 flex justify-center items-center hover:bg-red-50" title="Eliminar sede"><span className="material-symbols-outlined text-[20px]">delete</span></button>
                  </div>
                )}
              </div>

            </div>

            <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              <div>
                <label className="block text-sm font-bold text-[#111] mb-2 uppercase tracking-wide">Número de Evento</label>
                <input name="numero_evento" value={formData.numero_evento} onChange={handleChange1} type="number" placeholder="Ej. 12" className="w-full h-[48px] px-3.5 py-2.5 text-base sm:text-sm border border-[#d6dee8] rounded-lg bg-white" min="0" autoComplete="off" />
              </div>
              <div>
                <label className="block text-sm font-bold text-[#111] mb-2 uppercase tracking-wide">Disciplina *</label>
                <div className="relative">
                  <input id="input-disciplina" name="disciplina" value={formData.disciplina} onChange={handleChange1} type="text" placeholder="Ej. BOX, MMA, KARATE" className={`w-full h-[48px] px-3.5 py-2.5 text-base sm:text-sm border rounded-lg bg-white uppercase ${formErrors.includes('disciplina') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#d6dee8]'}`} required autoComplete="off" />
                  {tooltipField === 'disciplina' && <ValidationTooltip message="Completa este campo" />}
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-[#111] mb-2 uppercase tracking-wide">Fecha *</label>
                <div className="relative">
                  <input id="input-fecha" name="fecha" value={formData.fecha} onChange={handleChange1} type="date" className={`w-full h-[48px] px-3.5 py-2.5 text-base sm:text-sm border rounded-lg bg-white cursor-pointer ${formErrors.includes('fecha') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#d6dee8]'}`} required />
                  {tooltipField === 'fecha' && <ValidationTooltip message="Completa este campo" />}
                </div>
              </div>
            </div>

            <hr className="my-6 sm:my-8 border-[#e1e8f0]" />

            {/* ZONA DE CARGA DE LOGO DE EVENTO HIBRIDA */}
            <div className="mb-6 grid grid-cols-1 md:grid-cols-3 sm:grid-cols-2 gap-4 sm:gap-5">
              {[
                {
                  key: 'logo',
                  title: 'Logo Principal *',
                  muted: false,
                  crammLabel: 'LOGO CRAMM',
                  urlId: 'input-logo-url',
                  uploadId: 'logo-upload',
                  urlPlaceholder: 'Pega la URL del logo (.png, .jpg)',
                  previewAlt: 'Logo Preview',
                  isRequired: true,
                  checkerBg: false,
                  mode: logoMode,
                  setMode: setLogoMode,
                  urlInput: logoUrlInput,
                  setUrlInput: setLogoUrlInput,
                  file: logoFile,
                  setFile: setLogoFile,
                },
                {
                  key: 'logo2',
                  title: 'Logo Secundario (Opcional)',
                  muted: true,
                  crammLabel: 'LOGO CRAMM',
                  urlId: undefined,
                  uploadId: 'logo2-upload',
                  urlPlaceholder: 'URL opcional...',
                  previewAlt: 'Logo Preview',
                  isRequired: false,
                  checkerBg: false,
                  mode: logo2Mode,
                  setMode: setLogo2Mode,
                  urlInput: logo2UrlInput,
                  setUrlInput: setLogo2UrlInput,
                  file: logo2File,
                  setFile: setLogo2File,
                },
                {
                  key: 'watermark',
                  title: 'Marca de Agua (Centro)',
                  muted: true,
                  crammLabel: 'MARCA CRAMM',
                  urlId: undefined,
                  uploadId: 'watermark-upload',
                  urlPlaceholder: 'URL opcional...',
                  previewAlt: 'Watermark Preview',
                  isRequired: false,
                  checkerBg: true,
                  mode: watermarkMode,
                  setMode: setWatermarkMode,
                  urlInput: watermarkUrlInput,
                  setUrlInput: setWatermarkUrlInput,
                  file: watermarkFile,
                  setFile: setWatermarkFile,
                },
              ].map((cfg) => {
                const clearLogoError = () => {
                  if (cfg.isRequired && formErrors.includes('logo')) {
                    setFormErrors(prev => prev.filter(f => f !== 'logo'));
                  }
                  if (cfg.isRequired && tooltipField === 'logo') {
                    setTooltipField(null);
                  }
                };
                const hasSelection = cfg.mode === 'cramm' || (cfg.mode === 'url' && cfg.urlInput.trim() !== '') || (cfg.mode === 'file' && !!cfg.file);
                const previewSrc = cfg.mode === 'cramm'
                  ? '/logo_cramm.png'
                  : (cfg.mode === 'url' ? cfg.urlInput : (cfg.file ? URL.createObjectURL(cfg.file) : ''));

                const handleClearMedia = () => {
                  cfg.setMode('url');
                  cfg.setUrlInput('');
                  cfg.setFile(null);
                  const fileEl = document.getElementById(cfg.uploadId);
                  if (fileEl) fileEl.value = '';
                };

                return (
                  <div key={cfg.key} className="bg-[#f8f9fa] p-4 rounded-xl border border-[#e5e9ef] flex flex-col">
                    <label className={`block text-sm font-bold mb-2.5 uppercase tracking-wide ${cfg.muted ? 'text-gray-600' : 'text-[#111]'}`}>{cfg.title}</label>

                    <div className="grid grid-cols-3 gap-1 mb-3 p-1 bg-gray-200/80 rounded-lg">
                      <button type="button" onClick={() => { cfg.setMode('url'); clearLogoError(); }} className={`min-h-[38px] py-1.5 px-1 rounded-md text-xs sm:text-[11px] font-bold cursor-pointer transition-all outline-none ${cfg.mode === 'url' ? 'bg-white text-[#111] shadow-sm border border-gray-200' : 'text-gray-600 hover:text-gray-900'}`}>URL</button>
                      <button type="button" onClick={() => { cfg.setMode('file'); clearLogoError(); }} className={`min-h-[38px] py-1.5 px-1 rounded-md text-xs sm:text-[11px] font-bold cursor-pointer transition-all outline-none ${cfg.mode === 'file' ? 'bg-white text-[#111] shadow-sm border border-gray-200' : 'text-gray-600 hover:text-gray-900'}`}>ARCHIVO</button>
                      <button type="button" onClick={() => { cfg.setMode('cramm'); clearLogoError(); }} className={`min-h-[38px] py-1.5 px-1 rounded-md text-xs sm:text-[11px] font-bold cursor-pointer transition-all outline-none ${cfg.mode === 'cramm' ? 'bg-white text-[#b91d22] shadow-sm border border-red-200' : 'text-gray-600 hover:text-[#b91d22]'}`}>{cfg.crammLabel}</button>
                    </div>

                    {cfg.mode === 'url' && (
                      <div className="relative">
                        <input id={cfg.urlId} type="text" value={cfg.urlInput} onChange={(e) => { cfg.setUrlInput(e.target.value); clearLogoError(); }} placeholder={cfg.urlPlaceholder} className={`w-full min-h-[46px] px-3 py-2.5 text-base sm:text-xs border rounded-lg bg-white ${cfg.isRequired && formErrors.includes('logo') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#d6dee8]'}`} />
                        {cfg.isRequired && tooltipField === 'logo' && <ValidationTooltip message="Completa este campo" />}
                      </div>
                    )}
                    {cfg.mode === 'file' && (
                      <div className="w-full relative">
                        <label htmlFor={cfg.uploadId} className={`flex items-center justify-center gap-2 w-full min-h-[46px] px-3 py-2.5 text-sm sm:text-xs font-bold border rounded-lg bg-white hover:bg-red-50 cursor-pointer transition-all uppercase tracking-tight ${cfg.isRequired && formErrors.includes('logo') ? 'border-red-500 ring-1 ring-red-500 text-red-500' : 'text-[#b91d22] border-[#b91d22]'}`}>
                          <span className="material-symbols-outlined text-lg sm:text-base">cloud_upload</span>
                          Seleccionar Archivo
                        </label>
                        {cfg.isRequired && tooltipField === 'logo' && <ValidationTooltip message="Completa este campo" />}
                        <input id={cfg.uploadId} type="file" accept="image/*" onChange={(e) => { if (e.target.files && e.target.files.length > 0) { cfg.setFile(e.target.files[0]); clearLogoError(); } }} className="hidden" />
                        <div className="mt-1.5 px-1 text-xs sm:text-[11px] text-gray-500 truncate">
                          {cfg.file ? `📄 ${cfg.file.name}` : 'Ningún archivo seleccionado'}
                        </div>
                      </div>
                    )}

                    {hasSelection && (
                      <div className="mt-3 flex flex-col gap-2">
                        <div className={`w-full h-[140px] border border-[#e1e8f0] rounded-lg flex justify-center items-center overflow-hidden bg-white shadow-sm p-2 ${cfg.checkerBg ? "bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIj48L3JlY3Q+CjxyZWN0IHg9IjQiIHk9IjQiIHdpZHRoPSI0IiBoZWlnaHQ9IjQiIGZpbGw9IiNlZWUiPjwvcmVjdD4KPC9zdmc+')]" : ''}`}>
                          <img key={previewSrc} src={previewSrc} alt={cfg.previewAlt} className={`max-w-full max-h-full object-contain ${cfg.checkerBg ? 'mix-blend-multiply' : ''}`} onError={(e) => e.target.style.display = 'none'} />
                        </div>
                        <button
                          type="button"
                          onClick={handleClearMedia}
                          className="w-full min-h-[42px] py-2 px-3 text-sm sm:text-xs font-bold text-red-600 hover:text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          title={`Quitar ${cfg.title.toLowerCase()}`}
                        >
                          <span className="material-symbols-outlined text-[18px] sm:text-[15px]">delete</span>
                          Quitar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <hr className="my-6 sm:my-8 border-[#e1e8f0]" />

            {/* ZONA DE CATEGORIAS DE PELEA (NUEVA ARQUITECTURA DINAMICA) */}
            <div className="mb-6">
              <div className="mb-3.5">
                <h3 className="text-lg font-bold text-[#b91d22] m-0 flex items-center gap-2">
                  <span className="bg-[#b91d22] text-white w-7 h-7 rounded-full flex justify-center items-center text-[13px] shadow-sm shrink-0"><span className="material-symbols-outlined text-[16px]">sports_mma</span></span>
                  Estructura y Tipos de Peleas
                </h3>
                <p className="text-sm text-gray-600 mt-1.5">Crea bloques de combates. Escribe el Tipo (ej. <i>Amateur 60kg</i>, <i>Profesional</i>) e ingresa cuántas peleas son.</p>
              </div>

              <div className="space-y-3 bg-[#f8f9fa] p-3.5 sm:p-4 rounded-xl border border-[#e5e9ef]">
                <div className="grid grid-cols-[1fr_76px_auto] sm:grid-cols-[1fr_90px_auto] items-center gap-2 sm:gap-3 px-0.5 text-xs font-bold uppercase tracking-wide text-gray-500">
                  <span>Categoría</span>
                  <span className="text-center">Peleas</span>
                  <span className="w-[44px]"></span>
                </div>
                {categorias.map((cat, idx) => (
                  <div key={cat.id} className="grid grid-cols-[1fr_76px_auto] sm:grid-cols-[1fr_90px_auto] items-center gap-2 sm:gap-3 relative">
                    <input id={idx === 0 ? 'input-cat-tipo-0' : undefined} type="text" placeholder="Ej. PRELIMINAR" value={cat.tipo} onChange={(e) => updateCategoria(idx, 'tipo', e.target.value)} className={`w-full min-w-0 h-[48px] px-3 py-2.5 text-base sm:text-sm border rounded-lg bg-white focus:border-[#888] outline-none uppercase ${formErrors.includes('categories') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#ccc]'}`} required />
                    {tooltipField === 'categories' && idx === 0 && <ValidationTooltip message="Completa este campo" />}
                    <input id={idx === 0 ? 'input-cat-cant-0' : undefined} type="number" placeholder="Cant." min="1" max="40" value={cat.cant} onChange={(e) => updateCategoria(idx, 'cant', e.target.value)} className={`w-full h-[48px] px-2 py-2.5 text-base sm:text-sm border rounded-lg bg-white text-center focus:border-[#888] outline-none ${formErrors.includes('categories') ? 'border-red-500 ring-1 ring-red-500' : 'border-[#ccc]'}`} required title="Cantidad de peleas de este tipo" />

                    {/* Botón borrar fila solo si hay más de 1 categoría */}
                    {categorias.length > 1 ? (
                      <button type="button" onClick={() => removeCategoria(idx)} className="w-[44px] h-[48px] text-red-500 border border-red-200 hover:bg-red-50 rounded-lg bg-white flex justify-center items-center" title="Quitar Categoría"><span className="material-symbols-outlined text-xl">close</span></button>
                    ) : (
                      <div className="w-[44px]"></div> // Spacer visual
                    )}
                  </div>
                ))}

                <button type="button" onClick={agregarCategoria} className="w-full sm:w-auto min-h-[46px] mt-1 px-4 py-2.5 text-sm text-[#3a475a] font-bold bg-white hover:bg-gray-50 border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <span className="material-symbols-outlined text-lg">add</span> Añadir otro Nuevo Tipo de Pelea
                </button>
              </div>
            </div>

            <div className="mt-7 sm:mt-10 text-center pb-2">
              <button type="submit" className="w-full sm:w-[280px] min-h-[52px] bg-[#3a475a] hover:bg-[#2a3442] text-white border-none py-3.5 px-6 text-base font-bold rounded-lg cursor-pointer tracking-wide transition-colors shadow-md">
                INICIAR REGISTRO
              </button>
            </div>
          </form>
        )}

        {/* MÚLTIPLES PASOS DINÁMICOS DE PELEADORES PREDIBUJADOS */}
        {!isSuccess && currentStep > 1 && currentStep <= fightFormsData.length + 1 && renderPeleasPaso()}

        {/* PASO EXCLUSIVO: RESUMEN GENERAL PRE-GUARDADO */}
        {!isSuccess && currentStep === fightFormsData.length + 2 && renderResumenFinal()}

      </div>

      {/* CUSTOM ALERT / CONFIRM MODAL */}
      {renderConfirmModal()}

    </div>
  )
}

export default App
