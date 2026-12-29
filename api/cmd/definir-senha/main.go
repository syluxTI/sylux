package main

import (
	"bufio"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"strings"

	"github.com/syluxTI/sylux-api/internal/auth"
)

const (
	projeto  = "e91e1e75-62fe-4b85-b273-2315a5c8d790"
	servico  = "api"
	ambiente = "production"
	variavel = "SYLUX_ADMIN_PASSWORD_HASH"
)

func main() {
	mostrar := flag.Bool("mostrar", false, "só imprime o hash, sem gravar no Railway")
	flag.Parse()

	leitor := bufio.NewReader(os.Stdin)
	fmt.Print("Nova senha do administrador: ")
	senha, _ := leitor.ReadString('\n')
	senha = strings.TrimSpace(senha)
	fmt.Print("Repita a senha: ")
	repete, _ := leitor.ReadString('\n')
	if senha == "" || senha != strings.TrimSpace(repete) {
		fmt.Println("As senhas não conferem ou estão vazias. Nada foi alterado.")
		os.Exit(1)
	}

	hash, err := auth.GenerateAdminPasswordHash(senha)
	if err != nil {
		fmt.Println("Não foi possível gerar o hash:", err)
		os.Exit(1)
	}
	if *mostrar {
		fmt.Println(hash)
		return
	}

	cmd := exec.Command("railway", "variable", "set", variavel, "--stdin",
		"-p", projeto, "-s", servico, "-e", ambiente)
	cmd.Stdin = strings.NewReader(hash)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		fmt.Println("O Railway recusou a alteração:", err)
		os.Exit(1)
	}
	fmt.Println("Senha gravada. A API reinicia sozinha em cerca de um minuto; depois é só entrar no hub.")
}
