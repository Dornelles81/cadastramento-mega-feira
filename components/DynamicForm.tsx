'use client'

import { useState, useEffect } from 'react'
import DocumentField from './DocumentField'
import FileField from './FileField'
import { isValidCPF } from '../lib/participants/documento'
import { formatarTelefone, validarTelefone } from '../lib/participants/telefone'
import { paisesDestaque, paisesRestantes, ehCodigoPaisValido } from '../lib/participants/paises'
import { PAISES_PADRAO, paisPadraoDe } from '../lib/participants/pais-evento'
import {
  DDIS, type Ddi, exemploDeTelefone, lerTelefoneEstrangeiro, montarTelefone, telefoneEstrangeiroValido
} from '../lib/participants/telefone-internacional'
import { useLocale, useTranslations } from 'next-intl'

interface FormField {
  fieldName: string
  label: string
  type: string
  required: boolean
  placeholder?: string
  options?: string[]
  validation?: any
}

interface DocumentFieldConfig {
  documentType: string
  label: string
  description?: string
  required: boolean
  enableOCR: boolean
  acceptedFormats?: any
  maxSizeMB: number
  order: number
}

interface DynamicFormProps {
  onSubmit: (data: any) => void
  onBack?: () => void
  eventCode?: string
  initialData?: any
  /**
   * Cadastro via link do stand: o stand é fixado pelo token validado no
   * servidor — mostra um aviso no lugar do antigo seletor público de stands
   * (removido conforme SPEC acesso-por-stand).
   */
  fixedStand?: { name: string; code: string; location?: string | null }
  /**
   * Edição self-service: CPF chega mascarado e read-only (o update ignora CPF).
   * Desabilita o input e pula a validação de 11 dígitos para o valor mascarado.
   */
  cpfReadOnly?: boolean
  /**
   * Evento aceita documento estrangeiro (EventConfig.allowForeignDocument).
   * Sem isto o formulário é EXATAMENTE o de sempre: campo CPF, máscara de 11
   * dígitos e validação de dígitos verificadores.
   */
  permiteDocumentoEstrangeiro?: boolean
  /**
   * País padrão do evento (EventConfig.defaultCountry). Vazio = Brasil, e o
   * formulário é o de sempre. Com 'PY' abre em Cédula de Identidad, oferece
   * outro documento (CPF incluído) e o telefone ganha o seletor de código.
   */
  paisPadrao?: string | null
  /**
   * Documento já informado, ao VOLTAR para o formulário (recusa do servidor,
   * botão voltar). Só usado em evento com país padrão. Sem ele, um `cpf`
   * preenchido em initialData é um CPF.
   */
  documentoInicial?: { tipo?: string | null; pais?: string | null } | null
}

// O telefone vive no formulário sem o código do país (que fica no seletor) e
// sai de novo com ele no envio. Brasileiro não é tocado.
const semCodigoDoPais = (dados: any) => {
  const e = lerTelefoneEstrangeiro(dados?.phone)
  return e ? { ...dados, phone: e.numero } : dados
}

// Campo file com OCR é renderizado como DocumentField, cujo valor vive em
// documentData (não em formData). A validação de "obrigatório" precisa olhar lá.
function isOcrDocumentField(field: { type: string; validation?: any }): boolean {
  return field.type === 'file' && !!field.validation?.enableOCR
}

export default function DynamicForm({
  onSubmit, onBack, eventCode, initialData, fixedStand, cpfReadOnly,
  permiteDocumentoEstrangeiro = false, paisPadrao, documentoInicial
}: DynamicFormProps) {
  const t = useTranslations('Formulario')
  const tInt = useTranslations('Internacional')
  const locale = useLocale()

  // Os campos de SISTEMA (nome, CPF, e-mail, telefone) chegam de
  // /api/form-fields com rótulo fixo em português no código da API. Fora do pt,
  // o rótulo e o placeholder de texto vêm do idioma; os placeholders de FORMATO
  // (CPF e telefone, que são brasileiros) ficam como estão. Em pt nada muda —
  // inclusive rótulos de campos personalizados, que são texto do organizador.
  const localizarCampos = (lista: FormField[]): FormField[] => {
    if (locale === 'pt') return lista
    const sistema: Record<string, { label: string; placeholder?: string }> = {
      name: { label: t('systemFields.nameLabel'), placeholder: t('systemFields.namePlaceholder') },
      cpf: { label: t('systemFields.cpfLabel') },
      email: { label: t('systemFields.emailLabel'), placeholder: t('systemFields.emailPlaceholder') },
      phone: { label: t('systemFields.phoneLabel') }
    }
    return lista.map((f) => (sistema[f.fieldName] ? { ...f, ...sistema[f.fieldName] } : f))
  }
  // Marcação "não tenho CPF". Só existe quando o evento aceita — e ao ligar,
  // o campo deixa de ser CPF: some a máscara, o rótulo vira "Documento" e
  // aparecem tipo e país, que são metade da chave de unicidade.
  //
  // Com país padrão o ponto de partida é outro: o documento do país, sem
  // marcação nenhuma; `outroDoc` abre a escolha de tipo, onde 'CPF' é um tipo
  // da tela (não do banco: CPF segue sem documentType).
  const pais = cpfReadOnly ? null : paisPadraoDe(paisPadrao)
  const docDoPais = pais ? { tipo: PAISES_PADRAO[pais].documento as string, pais: pais as string } : null
  const [docDeEntrada] = useState(() => {
    if (!docDoPais) return { tipo: 'PP', pais: '', outro: false }
    if (documentoInicial?.tipo) {
      const tipo = documentoInicial.tipo
      const codigo = documentoInicial.pais || ''
      return { tipo, pais: codigo, outro: tipo !== docDoPais.tipo || codigo !== docDoPais.pais }
    }
    return initialData?.cpf ? { tipo: 'CPF', pais: '', outro: true } : { ...docDoPais, outro: false }
  })
  const [outroDoc, setOutroDoc] = useState(docDeEntrada.outro)
  const [semCpf, setSemCpf] = useState(!!docDoPais && docDeEntrada.tipo !== 'CPF')
  const [docTipo, setDocTipo] = useState(docDeEntrada.tipo)
  const [docPais, setDocPais] = useState(docDeEntrada.pais)
  // Seletor de código: no evento com país padrão, e também na edição de quem já
  // tem telefone estrangeiro gravado (mesma regra do servidor).
  const comDdi = paisPadraoDe(paisPadrao) !== null || lerTelefoneEstrangeiro(initialData?.phone) !== null
  const ddiDe = (telefone: any): Ddi => {
    const e = lerTelefoneEstrangeiro(telefone)
    if (e) return e.ddi
    const doEvento = paisPadraoDe(paisPadrao)
    return telefone || !doEvento ? '55' : PAISES_PADRAO[doEvento].ddi
  }
  const [ddi, setDdi] = useState<Ddi>(() => ddiDe(initialData?.phone))
  const [fields, setFields] = useState<FormField[]>([])
  const [documentFields, setDocumentFields] = useState<DocumentFieldConfig[]>([])
  // "Pedir documento no cadastro" ligada: o Obrigatório da tela Documentos vale.
  const [cobrarDocumentos, setCobrarDocumentos] = useState(false)
  const [formData, setFormData] = useState<any>(semCodigoDoPais(initialData) || {})
  const [documentData, setDocumentData] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState<any>({})
  const [uploadedFiles, setUploadedFiles] = useState<any>({})

  useEffect(() => {
    loadFormFields()
    loadDocumentFields()
  }, [eventCode])

  useEffect(() => {
    if (initialData) {
      setFormData(prev => ({ ...prev, ...semCodigoDoPais(initialData) }))
      if (comDdi && initialData.phone) setDdi(ddiDe(initialData.phone))
    }
  }, [initialData])

  const loadDocumentFields = async () => {
    try {
      const response = await fetch(`/api/public/document-fields${eventCode ? `?eventCode=${eventCode}` : ''}`)
      if (response.ok) {
        const data = await response.json()
        console.log('📄 Document fields loaded:', data.documents)
        setDocumentFields(data.documents || [])
        setCobrarDocumentos(data.cobrarObrigatorio === true)
      }
    } catch (error) {
      console.error('Failed to load document fields:', error)
      setDocumentFields([])
    }
  }

  const loadFormFields = async () => {
    try {
      console.log('🔄 Loading form fields...')
      
      // Default fields as fallback
      const defaultFields: FormField[] = [
        {
          fieldName: 'name',
          label: 'Nome Completo',
          type: 'text',
          required: true,
          placeholder: 'Digite seu nome completo'
        },
        {
          fieldName: 'cpf',
          label: 'CPF',
          type: 'text',
          required: true,
          placeholder: '000.000.000-00'
        },
        {
          fieldName: 'email',
          label: 'Email',
          type: 'email',
          required: false,
          placeholder: 'seu@email.com'
        },
        {
          fieldName: 'phone',
          label: 'Telefone',
          type: 'tel',
          required: true,
          placeholder: '(11) 99999-9999'
        }
      ]
      
      try {
        const response = await fetch(`/api/form-fields${eventCode ? `?eventCode=${eventCode}` : ''}`)
        
        if (response.ok) {
          const data = await response.json()
          console.log('📋 API Response:', data)
          
          // Use API fields if available, otherwise use defaults
          const rawFields = (data.fields && Array.isArray(data.fields) && data.fields.length > 0) 
            ? data.fields 
            : defaultFields
          
          // Filter out text configuration fields and internal system fields
          const fieldsArray = rawFields.filter((field: FormField) => 
            !field.fieldName?.startsWith('_text_') && 
            !field.fieldName?.startsWith('_system_')
          )
          
          console.log('📋 Filtered fields:', rawFields.length, '→', fieldsArray.length)
          setFields(localizarCampos(fieldsArray))
          
          // Initialize form data with default values, preserving initialData
          const defaultValues: any = {}
          fieldsArray.forEach((field: FormField) => {
            if (field.type === 'checkbox') {
              defaultValues[field.fieldName] = false
            } else {
              defaultValues[field.fieldName] = ''
            }
          })
          setFormData((prev: any) => ({ ...defaultValues, ...prev }))
          console.log('✅ Form initialized with:', fieldsArray.length, 'fields')
        } else {
          console.error('❌ Failed to fetch fields, using defaults. Status:', response.status)
          // Filter default fields too
          const filteredDefaults = defaultFields.filter((field: FormField) => 
            !field.fieldName?.startsWith('_text_') && 
            !field.fieldName?.startsWith('_system_')
          )
          setFields(localizarCampos(filteredDefaults))
        }
      } catch (fetchError) {
        console.error('Failed to fetch, using default fields:', fetchError)
        // Filter default fields in catch too
        const filteredDefaults = defaultFields.filter((field: FormField) => 
          !field.fieldName?.startsWith('_text_') && 
          !field.fieldName?.startsWith('_system_')
        )
        setFields(localizarCampos(filteredDefaults))

        // Initialize with filtered defaults, preserving initialData
        const defaultValues: any = {}
        filteredDefaults.forEach((field: FormField) => {
          defaultValues[field.fieldName] = field.type === 'checkbox' ? false : ''
        })
        setFormData((prev: any) => ({ ...defaultValues, ...prev }))
      }
    } catch (error) {
      console.error('Critical error in loadFormFields:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleFieldChange = (fieldName: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [fieldName]: value }))
    // Clear error for this field when user starts typing
    setErrors((prev: any) => ({ ...prev, [fieldName]: '' }))
  }

  const handleFileUpload = async (fieldName: string, file: File, field: FormField) => {
    try {
      // Check file size
      const maxSize = field.validation?.maxSize || 5
      if (file.size > maxSize * 1024 * 1024) {
        setErrors((prev: any) => ({ 
          ...prev, 
          [fieldName]: t('fileTooBig', { max: maxSize }) 
        }))
        return
      }

      // Check file type if specified
      if (field.options && field.options.length > 0) {
        const extension = '.' + file.name.split('.').pop()?.toLowerCase()
        const allowedTypes = field.options.map(opt => opt.toLowerCase())
        if (!allowedTypes.some(type => extension.includes(type))) {
          setErrors((prev: any) => ({ 
            ...prev, 
            [fieldName]: t('fileTypeNotAllowed', { types: field.options.join(', ') }) 
          }))
          return
        }
      }

      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      })

      if (response.ok) {
        const data = await response.json()
        setUploadedFiles((prev: any) => ({ ...prev, [fieldName]: data.file }))
        handleFieldChange(fieldName, data.file.path)
        setErrors((prev: any) => ({ ...prev, [fieldName]: '' }))
      } else {
        setErrors((prev: any) => ({ 
          ...prev, 
          [fieldName]: t('uploadError') 
        }))
      }
    } catch (error) {
      console.error('Upload error:', error)
      setErrors((prev: any) => ({ 
        ...prev, 
        [fieldName]: t('uploadError') 
      }))
    }
  }

  const validateForm = () => {
    const newErrors: any = {}
    let isValid = true

    fields.forEach(field => {
      // Campos file com OCR (DocumentField) guardam o valor em documentData, não
      // em formData — validar onde o valor realmente vive.
      const filled = isOcrDocumentField(field)
        ? !!documentData[field.fieldName]?.imageData
        : !!formData[field.fieldName]
      if (field.required && !filled) {
        // Com país padrão o campo não se chama "CPF" — o erro também não pode.
        newErrors[field.fieldName] = field.fieldName === 'cpf' && pais && semCpf
          ? t('docNumberRequired')
          : t('required', { label: field.label })
        isValid = false
      }

      // Special validations
      if (field.fieldName === 'cpf' && !cpfReadOnly && formData[field.fieldName]) {
        if (semCpf) {
          // Documento estrangeiro NÃO tem formato validável — cada país tem o
          // seu. O piso mínimo recusa campo em branco e digitação acidental; o
          // resto da validação é do servidor, que conhece o evento.
          const numero = String(formData[field.fieldName]).replace(/[^0-9A-Za-z]/g, '')
          if (numero.length < 4) {
            newErrors[field.fieldName] = t('docNumberRequired')
            isValid = false
          }
          if (!ehCodigoPaisValido(docPais)) {
            newErrors[field.fieldName] = t('docCountryRequired')
            isValid = false
          }
        } else {
          // Dígitos verificadores, e não só o comprimento.
          //
          // Até 08/09/2026 a checagem aqui era `length !== 11`, então
          // "000.000.000-00" passava: a pessoa avançava, TIRAVA A FOTO INTEIRA
          // e só no fim recebia um alert "CPF inválido", sem saber qual campo
          // corrigir. O servidor sempre recusou (o registrar valida de
          // verdade), mas recusar depois da selfie é uma experiência muito
          // diferente de recusar no campo.
          //
          // É a mesma função do servidor — quinta cópia da regra virando uma
          // implementação só.
          if (!isValidCPF(formData[field.fieldName])) {
            newErrors[field.fieldName] = t('cpfInvalid')
            isValid = false
          }
        }
      }

      // Telefone: a regra VIVE no servidor desde sempre, mas só lá — quem
      // digitasse o celular sem DDD preenchia tudo, TIRAVA A FOTO e recebia
      // «"phone" length must be at least 10 characters long», em inglês e sem
      // dizer o campo. Mesma história do CPF: a checagem existia no repo
      // (PersonalDataForm, componente morto) e o formulário vivo não a usava.
      // Agora é a mesma função dos dois lados — ver lib/participants/telefone.
      if (field.type === 'tel') {
        const valor = formData[field.fieldName]
        if (field.fieldName === 'phone' && comDdi && ddi !== '55') {
          if ((valor || field.required) && !telefoneEstrangeiroValido(ddi, valor)) {
            newErrors[field.fieldName] = tInt(`telefone.${ddi}`)
            isValid = false
          }
        } else if (valor) {
          const resultado = validarTelefone(valor)
          if (!resultado.ok) {
            // Mesma decisão da lib; o código só escolhe a frase no idioma.
            newErrors[field.fieldName] = t(`telefone.${resultado.codigo}`)
            isValid = false
          }
        } else if (field.required) {
          // Substitui o "Telefone é obrigatório" genérico: dizer o que fazer
          // custa o mesmo que dizer que faltou.
          newErrors[field.fieldName] = t('telefone.padrao')
          isValid = false
        }
      }

      if (field.type === 'email' && formData[field.fieldName]) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!emailRegex.test(formData[field.fieldName])) {
          newErrors[field.fieldName] = t('emailInvalid')
          isValid = false
        }
      }
    })

    // Sem a opção ligada, nada aqui: é o comportamento de sempre.
    if (cobrarDocumentos) {
      documentFields.forEach((doc) => {
        if (doc.required && !documentData[doc.documentType]?.imageData) {
          newErrors[doc.documentType] = t('required', { label: doc.label })
          isValid = false
        }
      })
    }

    setErrors(newErrors)
    return isValid
  }

  const handleDocumentChange = (documentType: string, data: any) => {
    setDocumentData((prev: any) => ({ 
      ...prev, 
      [documentType]: data 
    }))
  }

  const handleOCRExtract = (extractedData: any) => {
    // Auto-fill form fields with OCR data
    if (extractedData.name) {
      setFormData((prev: any) => ({ ...prev, name: extractedData.name }))
    }
    if (extractedData.cpf) {
      setFormData((prev: any) => ({ ...prev, cpf: extractedData.cpf }))
    }
    // Add more fields as needed
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (validateForm()) {
      // Combine form data with document data
      const completeData = {
        ...formData,
        ...(comDdi ? { phone: montarTelefone(ddi, formData.phone) } : {}),
        documents: documentData,
        // Só viajam quando a pessoa marcou. Ausentes = cadastro de brasileiro,
        // e o servidor segue pelo caminho do CPF.
        ...(semCpf
          ? { documentType: docTipo, documentCountry: docPais }
          : {})
      }
      onSubmit(completeData)
    }
  }

  const renderField = (field: FormField) => {
    switch (field.type) {
      case 'select':
        return (
          <select
            name={field.fieldName}
            value={formData[field.fieldName]}
            onChange={(e) => handleFieldChange(field.fieldName, e.target.value)}
            required={field.required}
            className="w-full px-4 py-3 border border-white/30 rounded-lg text-base focus:ring-2 focus:ring-primary focus:border-primary bg-white text-gray-900"
          >
            <option value="">{t('selectPlaceholder')}</option>
            {field.options?.map(option => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        )

      case 'textarea':
        return (
          <textarea
            name={field.fieldName}
            value={formData[field.fieldName]}
            onChange={(e) => handleFieldChange(field.fieldName, e.target.value)}
            required={field.required}
            placeholder={field.placeholder}
            rows={4}
            className="w-full px-4 py-3 border border-white/30 rounded-lg text-base focus:ring-2 focus:ring-primary focus:border-primary bg-white text-gray-900 placeholder-gray-500"
          />
        )

      case 'checkbox':
        return (
          <label className="flex items-center space-x-3 cursor-pointer">
            <input
              type="checkbox"
              name={field.fieldName}
              checked={formData[field.fieldName]}
              onChange={(e) => handleFieldChange(field.fieldName, e.target.checked)}
              className="h-5 w-5 text-primary accent-primary rounded"
            />
            <span className="text-gray-200">{field.placeholder || t('checkboxDefault')}</span>
          </label>
        )

      case 'tel':
        if (field.fieldName === 'phone' && comDdi) {
          return (
            <div className="flex gap-2">
              <select
                name="phoneCountry"
                aria-label={tInt('ddiLabel')}
                value={ddi}
                onChange={(e) => {
                  const novo = e.target.value as Ddi
                  setDdi(novo)
                  handleFieldChange('phone', novo === '55' ? formatarTelefone(formData.phone) : String(formData.phone || '').replace(/[()]/g, ''))
                }}
                className="px-3 py-3 border border-white/30 rounded-lg text-base bg-white text-gray-900"
              >
                {DDIS.map((codigo) => (
                  <option key={codigo} value={codigo}>{tInt(`ddi.${codigo}`)}</option>
                ))}
              </select>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={(e) => handleFieldChange('phone', ddi === '55'
                  ? formatarTelefone(e.target.value)
                  : e.target.value.replace(/[^\d\s+-]/g, ''))}
                required={field.required}
                placeholder={ddi === '55' ? field.placeholder : exemploDeTelefone(ddi)}
                className="flex-1 min-w-0 px-4 py-3 border border-white/30 rounded-lg text-base focus:ring-2 focus:ring-primary focus:border-primary bg-white text-gray-900 placeholder-gray-500"
              />
            </div>
          )
        }
        return (
          <input
            type="tel"
            name={field.fieldName}
            value={formData[field.fieldName]}
            // Formata celular E fixo. A máscara anterior só casava com 11
            // dígitos, então o fixo aparecia cru na tela — parecia defeito do
            // campo antes mesmo de o servidor recusar. Ver telefone.ts.
            onChange={(e) => handleFieldChange(field.fieldName, formatarTelefone(e.target.value))}
            required={field.required}
            placeholder={field.placeholder}
            className="w-full px-4 py-3 border border-white/30 rounded-lg text-base focus:ring-2 focus:ring-primary focus:border-primary bg-white text-gray-900 placeholder-gray-500"
          />
        )

      case 'file':
        // Use DocumentField if OCR is enabled, otherwise use FileField
        if (field.validation?.enableOCR) {
          return (
            <DocumentField
              documentType={field.fieldName}
              label={field.label}
              description={field.placeholder}
              required={field.required}
              enableOCR={true}
              acceptedFormats={field.options || ['jpg', 'jpeg', 'png', 'pdf']}
              maxSizeMB={field.validation?.maxSize || 5}
              value={documentData[field.fieldName]}
              onChange={(data) => handleDocumentChange(field.fieldName, data)}
              onOCRExtract={handleOCRExtract}
            />
          )
        }
        return (
          <FileField
            fieldName={field.fieldName}
            label={field.label}
            placeholder={field.placeholder}
            required={field.required}
            accept={field.options || []}
            maxSizeMB={field.validation?.maxSize || 5}
            value={uploadedFiles[field.fieldName]}
            onChange={(data) => {
              if (data) {
                // Store file data in uploadedFiles state
                setUploadedFiles(prev => ({
                  ...prev,
                  [field.fieldName]: {
                    ...data,
                    originalName: data.fileName,
                    size: data.fileSize || 0
                  }
                }))
                // Also update form data
                handleFieldChange(field.fieldName, data.fileName)
              } else {
                // Remove file
                setUploadedFiles(prev => {
                  const newFiles = { ...prev }
                  delete newFiles[field.fieldName]
                  return newFiles
                })
                handleFieldChange(field.fieldName, '')
              }
            }}
          />
        )

      case 'text':
        if (field.fieldName === 'cpf') {
          if (cpfReadOnly) {
            // Edição: CPF mascarado e não-editável (update ignora CPF)
            return (
              <input
                type="text"
                name={field.fieldName}
                value={formData[field.fieldName] || ''}
                disabled
                readOnly
                title={t('cpfLocked')}
                className="w-full px-4 py-3 border border-white/20 rounded-lg text-base bg-gray-100 text-gray-500 cursor-not-allowed"
              />
            )
          }
          return (
            <input
              type="text"
              name={field.fieldName}
              value={formData[field.fieldName]}
              onChange={(e) => {
                if (semCpf) {
                  // Texto livre: sem máscara e sem teto de 14, que sao do CPF.
                  // Passaporte tem letras; documento de outro pais pode ser mais
                  // longo. Quem normaliza e o servidor.
                  handleFieldChange(field.fieldName, e.target.value)
                  return
                }
                const value = e.target.value.replace(/\D/g, '')
                const formatted = value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
                handleFieldChange(field.fieldName, formatted)
              }}
              required={field.required}
              placeholder={semCpf ? (pais && !outroDoc ? PAISES_PADRAO[pais].exemploDocumento : '') : field.placeholder}
              maxLength={semCpf ? 40 : 14}
              className="w-full px-4 py-3 border border-white/30 rounded-lg text-base focus:ring-2 focus:ring-primary focus:border-primary bg-white text-gray-900 placeholder-gray-500"
            />
          )
        }
        // fallthrough to default

      default:
        return (
          <input
            type={field.type}
            name={field.fieldName}
            value={formData[field.fieldName] || ''}
            onChange={(e) => handleFieldChange(field.fieldName, e.target.value)}
            required={field.required}
            placeholder={field.placeholder}
            className="w-full px-4 py-3 border border-white/30 rounded-lg text-base focus:ring-2 focus:ring-primary focus:border-primary bg-white text-gray-900 placeholder-gray-500"
          />
        )
    }
  }

  // Tipo e país do documento, usados pela marcação "não tenho CPF" e pela "tenho
  // outro documento". `comCpf` só na segunda, onde o CPF não é o padrão.
  const seletorDeTipo = (comCpf = false) => (
    <div>
      <label className="block text-sm font-medium text-white mb-2">
        {t('docType')} <span className="text-red-400">*</span>
      </label>
      <select
        value={docTipo}
        onChange={(e) => {
          const novo = e.target.value
          // Entrar ou sair do CPF troca a regra do campo: o digitado não serve.
          if (comCpf && (novo === 'CPF' || docTipo === 'CPF')) handleFieldChange('cpf', '')
          if (comCpf) setSemCpf(novo !== 'CPF')
          setDocTipo(novo)
        }}
        className="w-full px-4 py-3 border border-white/30 rounded-lg text-base bg-white text-gray-900"
      >
        <option value="PP">{t('docTypes.PP')}</option>
        {comCpf && <option value="CPF">{tInt('cpf')}</option>}
        <option value="DNI">{t('docTypes.DNI')}</option>
        <option value="CI">{t('docTypes.CI')}</option>
        <option value="OUTRO">{t('docTypes.OUTRO')}</option>
      </select>
    </div>
  )

  const seletorDePais = () => (
    <div>
      <label className="block text-sm font-medium text-white mb-2">
        {t('docCountry')} <span className="text-red-400">*</span>
      </label>
      {/* ⚠️ NUNCA texto livre aqui. A primeira versão pedia 2
          letras e truncava o que fosse digitado: quem escrevia
          "Paraguay" gravava PA — que é o Panamá. O código sai
          válido e errado, sem sinal nenhum, e o país é METADE
          da chave de unicidade. Escolhe-se pelo NOME; o código
          ISO viaja por trás. */}
      <select
        value={docPais}
        onChange={(e) => setDocPais(e.target.value)}
        className="w-full px-4 py-3 border border-white/30 rounded-lg text-base bg-white text-gray-900"
      >
        <option value="">{t('selectCountry')}</option>
        <optgroup label={t('mostCommon')}>
          {paisesDestaque(locale).map((pais) => (
            <option key={pais.codigo} value={pais.codigo}>{pais.nome}</option>
          ))}
        </optgroup>
        <optgroup label={t('allCountries')}>
          {paisesRestantes(locale).map((pais) => (
            <option key={pais.codigo} value={pais.codigo}>{pais.nome}</option>
          ))}
        </optgroup>
      </select>
    </div>
  )

  if (loading) {
    return (
      <div className="bg-white/10 backdrop-blur-sm rounded-lg p-6 border border-white/20">
        <div className="text-center py-8">
          <div className="spinner mx-auto mb-4"></div>
          <p className="text-gray-300">{t('loading')}</p>
        </div>
      </div>
    )
  }

  console.log('🎨 Rendering form with fields:', fields.length, 'fields')
  
  return (
    <form onSubmit={handleSubmit} className="bg-white/10 backdrop-blur-sm rounded-lg p-6 border border-white/20 space-y-4">
      {fields.length === 0 && documentFields.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-gray-300">{t('noFields')}</p>
          <p className="text-sm text-gray-400 mt-2">{t('noFieldsHint')}</p>
        </div>
      ) : (
        <>
          {/* Stand fixado pelo link de acesso — sem seleção pelo usuário */}
          {fixedStand && (
            <div className="bg-verde-agua/15 border border-verde-agua/40 rounded-lg p-4 mb-4">
              <p className="text-sm font-medium text-white">
                {t.rich('stand', { name: fixedStand.name, strong: (c) => <strong className="text-verde-agua">{c}</strong> })}
                {fixedStand.location && (
                  <span className="text-white/60"> — {fixedStand.location}</span>
                )}
              </p>
              <p className="text-xs text-white/60 mt-1">
                {t('standHint')}
              </p>
            </div>
          )}

          {/* Render text fields */}
          {fields
            .filter(field => {
              // No cadastro via link, campos de seleção de stand/capacidade
              // não se aplicam — o stand vem do token validado no servidor
              if (fixedStand && (
                field.fieldName.toLowerCase() === 'estande' ||
                field.validation?.hasLimits
              )) {
                return false
              }
              return true
            })
            .map((field) => {
              console.log('Rendering field:', field.fieldName, field.type)
              return (
                <div key={field.fieldName}>
                  {/* Campos file (FileField/DocumentField) renderizam o próprio
                      label — não duplicar com o do wrapper. */}
                  {field.type !== 'checkbox' && field.type !== 'file' && (
                    <label className="block text-sm font-medium text-white mb-2">
                      {/* Rótulo honesto: marcada a opção, o campo deixa de ser
                          CPF e passar a chamá-lo assim seria o campo mentindo. */}
                      {field.fieldName !== 'cpf' ? field.label
                        : pais && !outroDoc ? tInt(`documento.${pais}`)
                        : semCpf || (cpfReadOnly && paisPadraoDe(paisPadrao)) ? t('documentLabel')
                        : field.label}
                      {field.required && <span className="text-red-400">*</span>}
                    </label>
                  )}
                  {renderField(field)}
                  {errors[field.fieldName] && (
                    <p className="text-red-400 text-sm mt-1">{errors[field.fieldName]}</p>
                  )}

                  {/* ── MARCAÇÃO "NÃO TENHO CPF" ────────────────────────────
                      Só aparece no evento que aceita (allowForeignDocument) e
                      nunca na edição por link, onde o documento é imutável.
                      Tipo e país não são enfeite: os dois formam a chave de
                      unicidade junto do número — o mesmo DNI pode existir na
                      Argentina e no Paraguai, e sem o país os dois cadastros
                      virariam um só. */}
                  {field.fieldName === 'cpf' && docDoPais && (
                    <div className="mt-3">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          name="outroDocumento"
                          checked={outroDoc}
                          onChange={(e) => {
                            const outro = e.target.checked
                            setOutroDoc(outro)
                            setDocTipo(outro ? 'PP' : docDoPais.tipo)
                            setDocPais(outro ? '' : docDoPais.pais)
                            setSemCpf(true)
                            handleFieldChange('cpf', '')
                          }}
                          className="w-4 h-4 mt-0.5 rounded"
                        />
                        <span className="text-sm text-white/90">{tInt('outroDocumento')}</span>
                      </label>
                      {outroDoc && (
                        <div className="grid grid-cols-2 gap-3 mt-3">
                          {seletorDeTipo(true)}
                          {semCpf && seletorDePais()}
                        </div>
                      )}
                    </div>
                  )}

                  {field.fieldName === 'cpf' && permiteDocumentoEstrangeiro && !cpfReadOnly && !docDoPais && (
                    <div className="mt-3">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={semCpf}
                          onChange={(e) => {
                            setSemCpf(e.target.checked)
                            // O valor digitado até aqui foi formatado por outra
                            // regra (máscara de CPF, ou texto livre). Manter
                            // levaria pontuação de CPF para dentro de um
                            // passaporte, e vice-versa.
                            handleFieldChange('cpf', '')
                            setDocPais('')
                          }}
                          className="w-4 h-4 mt-0.5 rounded"
                        />
                        <span className="text-sm text-white/90">
                          {t('noCpf')}
                        </span>
                      </label>

                      {semCpf && (
                        <div className="grid grid-cols-2 gap-3 mt-3">
                          {seletorDeTipo()}
                          {seletorDePais()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          
          {/* Render document fields */}
          {documentFields.length > 0 && (
            <>
              {documentFields.length > 0 && fields.length > 0 && (
                <div className="border-t border-white/20 pt-4 mt-4">
                  <h3 className="text-sm font-semibold text-neon mb-3">
                    {t('documents')}
                  </h3>
                </div>
              )}
              
              {documentFields.map((docField) => (
                <div key={docField.documentType}>
                  <DocumentField
                    documentType={docField.documentType}
                    label={docField.label}
                    description={docField.description}
                    required={docField.required}
                    enableOCR={docField.enableOCR}
                    acceptedFormats={docField.acceptedFormats}
                    maxSizeMB={docField.maxSizeMB}
                    value={documentData[docField.documentType]}
                    onChange={(data) => handleDocumentChange(docField.documentType, data)}
                    onOCRExtract={handleOCRExtract}
                  />
                  {errors[docField.documentType] && (
                    <p className="text-red-400 text-sm mt-1">{errors[docField.documentType]}</p>
                  )}
                </div>
              ))}
            </>
          )}
        </>
      )}

      <div className="pt-4 space-y-3">
        <button
          type="submit"
          className="w-full py-4 bg-primary text-white rounded-lg font-semibold hover:bg-primary-dark transition-all duration-200 glow-primary"
        >
          {t('continue')}
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-full py-4 bg-white/10 text-white border border-white/20 rounded-lg font-semibold hover:bg-white/20 transition-all duration-200"
          >
            {t('back')}
          </button>
        )}
      </div>
    </form>
  )
}