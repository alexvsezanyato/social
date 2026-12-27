<?php

namespace App\Http\Controllers;

use App\Helpers\ViewInterface;
use Symfony\Component\HttpFoundation\Response;

class IndexController
{
    public function __construct(private ViewInterface $view)
    {
    }

    public function messages(): Response
    {
        return new Response($this->view->render('messages'));
    }

    public function index(): Response
    {
        return new Response($this->view->render('index'));
    }
}
