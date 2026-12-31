; Register a candidate editor without replacing the user's default.
; SHCTX follows the installation scope selected by the installer.
!define MARK3_CAPS "Software\Mark3\Capabilities"
!define MARK3_DOCUMENT "Mark3.Markdown"

; Configure the optional second checkbox on the standard MUI finish page.
; Keep electron-builder's launch checkbox and update arguments intact.
!macro customPageAfterChangeDir
  Var mark3DefaultLabel
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "$mark3DefaultLabel"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION Mark3OpenDefaults

  Function Mark3OpenDefaults
    ${If} $installMode == "all"
      StrCpy $1 "ms-settings:defaultapps?registeredAppMachine=Mark3"
    ${Else}
      StrCpy $1 "ms-settings:defaultapps?registeredAppUser=Mark3"
    ${EndIf}
    ${StdUtils.ExecShellAsUser} $0 "$1" "open" ""
  FunctionEnd
!macroend

!macro customInstall
  ${If} $LANGUAGE == 1040
    StrCpy $mark3DefaultLabel "Imposta Mark3 come predefinito per i file .md"
  ${Else}
    StrCpy $mark3DefaultLabel "Set Mark3 as default for .md files"
  ${EndIf}
  WriteRegStr SHCTX "Software\Classes\${MARK3_DOCUMENT}" "" "Markdown (Mark3)"
  WriteRegStr SHCTX "Software\Classes\${MARK3_DOCUMENT}\DefaultIcon" "" '"$appExe",0'
  WriteRegStr SHCTX "Software\Classes\${MARK3_DOCUMENT}\shell\open\command" "" '"$appExe" "%1"'
  WriteRegNone SHCTX "Software\Classes\.md\OpenWithProgids" "${MARK3_DOCUMENT}"
  WriteRegNone SHCTX "Software\Classes\.markdown\OpenWithProgids" "${MARK3_DOCUMENT}"
  WriteRegStr SHCTX "${MARK3_CAPS}" "ApplicationName" "Mark3"
  WriteRegStr SHCTX "${MARK3_CAPS}" "ApplicationDescription" "Mark3 - Offline Markdown editor"
  WriteRegStr SHCTX "${MARK3_CAPS}" "ApplicationIcon" '"$appExe",0'
  WriteRegStr SHCTX "${MARK3_CAPS}\FileAssociations" ".md" "${MARK3_DOCUMENT}"
  WriteRegStr SHCTX "${MARK3_CAPS}\FileAssociations" ".markdown" "${MARK3_DOCUMENT}"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Mark3" "${MARK3_CAPS}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Mark3"
  DeleteRegKey SHCTX "${MARK3_CAPS}"
  DeleteRegKey /ifempty SHCTX "Software\Mark3"
  DeleteRegValue SHCTX "Software\Classes\.md\OpenWithProgids" "${MARK3_DOCUMENT}"
  DeleteRegValue SHCTX "Software\Classes\.markdown\OpenWithProgids" "${MARK3_DOCUMENT}"
  DeleteRegKey SHCTX "Software\Classes\${MARK3_DOCUMENT}"
!macroend
